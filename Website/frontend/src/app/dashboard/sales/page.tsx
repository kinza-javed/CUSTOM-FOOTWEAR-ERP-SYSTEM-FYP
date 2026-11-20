"use client";

import { Banknote, Plus, Search, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

import { ExportButton } from "@/components/export-button";
import { BuyerPaymentModal, ContactFormModal, refreshKeys } from "@/components/forms";
import { ContactSelect, PAYMENT_METHODS, VariantSelect } from "@/components/pickers";
import { useToast } from "@/components/toast";
import {
  Badge, Card, Checkbox, EmptyState, ErrorState, Modal, PageHeader, Pager, SelectInput, Spinner, StatCard, Tabs, TextArea, TextInput,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { AllocationPreview, Contact, OrderStatus, Variant } from "@/lib/api-contracts";
import { formatDate, formatMoney, formatNumber, todayISO } from "@/lib/currency";
import { useContact, useContacts, useOrderStats, useOrders, usePayments } from "@/lib/hooks";
import { OrdersAPI } from "@/lib/orders-api";
import { ORDER_STATUS_TONE, PAYMENT_STATUS_TONE } from "@/lib/status";

type Tab = "invoices" | "buyers" | "payments";

export default function SalesPage() {
  return <Suspense fallback={<Spinner />}><Sales /></Suspense>;
}

function Sales() {
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>("invoices");
  const [creating, setCreating] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const { data: stats } = useOrderStats();
  const buyerFilter = params.get("buyer") ?? "";

  return (
    <>
      <PageHeader title="Sales & invoices" subtitle="Wholesale invoices in SAR with Smart Skip fulfilment and buyer credit."
        actions={<>
          <ExportButton kind="orders" />
          <button className="btn btn-ghost btn-sm" onClick={() => setReceiving(true)}><Banknote size={14} /> Receive payment</button>
          <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> New invoice</button>
        </>} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total billed" value={formatMoney(stats?.total_billed, "SAR")} tone="blue" hint={`${stats?.total_orders ?? 0} invoices`} />
        <StatCard label="Received" value={formatMoney(stats?.total_paid, "SAR")} tone="emerald" />
        <StatCard label="Outstanding" value={formatMoney(stats?.outstanding, "SAR")} tone="amber" hint={`${stats?.overdue_count ?? 0} overdue`} />
        <StatCard label="Smart Skip invoices" value={formatNumber(stats?.smart_skip_count)} tone="violet" hint="Fulfilled from transit/Pakistan" />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "invoices", label: "Invoices" }, { value: "buyers", label: "Buyers" }, { value: "payments", label: "Payments" }]} />
      {tab === "invoices" && <InvoicesTab buyerFilter={buyerFilter} />}
      {tab === "buyers" && <BuyersTab />}
      {tab === "payments" && <PaymentsTab />}
      <InvoiceModal open={creating} onClose={() => setCreating(false)} defaultBuyer={buyerFilter} />
      <BuyerPaymentModal open={receiving} onClose={() => setReceiving(false)} />
    </>
  );
}

function InvoicesTab({ buyerFilter }: { buyerFilter: string }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [payment, setPayment] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const { data, error, isLoading, mutate } = useOrders({ search, status, payment_status: payment, overdue: overdue || undefined, buyer: buyerFilter, page });

  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center gap-3 p-5">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-tertiary)" }} />
          <input className="input-field input-sm pl-9" placeholder="Invoice #, buyer, SKU…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <select className="input-field input-sm w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
          <option value="">All statuses</option>
          {(["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"] as OrderStatus[]).map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
        </select>
        <select className="input-field input-sm w-36" value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1); }} aria-label="Payment">
          <option value="">Any payment</option><option value="UNPAID">Unpaid</option><option value="PARTIAL">Partial</option><option value="PAID">Paid</option>
        </select>
        <Checkbox label="Overdue only" checked={overdue} onChange={(v) => { setOverdue(v); setPage(1); }} />
        {buyerFilter && <Link href="/dashboard/sales" className="btn btn-ghost btn-sm">Clear buyer filter</Link>}
      </div>
      {error ? <div className="p-5"><ErrorState error={error} onRetry={() => mutate()} /></div>
        : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No invoices" message="Create an invoice to sell stock to a buyer." />
        : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Invoice</th><th>Date</th><th>Buyer</th><th className="text-right">Dozens</th><th className="text-right">Total</th>
                <th className="text-right">Balance</th><th>Status</th><th>Payment</th><th>Due</th></tr></thead>
              <tbody>
                {data.results.map((o) => (
                  <tr key={o.id} className="cursor-pointer" onClick={() => router.push(`/dashboard/sales/invoice/${o.id}`)}>
                    <td className="font-mono">{o.order_number}{o.smart_skip_applied && <Zap size={12} className="ml-1 inline" style={{ color: "var(--accent-violet)" }} aria-label="Smart Skip" />}</td>
                    <td>{formatDate(o.order_date)}</td>
                    <td>{o.buyer_name}</td>
                    <td className="text-right font-mono">{o.total_quantity}</td>
                    <td className="text-right font-mono">{formatMoney(o.total_amount, o.currency)}</td>
                    <td className={`text-right font-mono ${o.balance_due > 0 ? "text-neg" : "text-pos"}`}>{formatMoney(o.balance_due, o.currency)}</td>
                    <td><Badge tone={ORDER_STATUS_TONE[o.status]}>{o.status.toLowerCase()}</Badge></td>
                    <td><Badge tone={PAYMENT_STATUS_TONE[o.payment_status]}>{o.payment_status.toLowerCase()}</Badge></td>
                    <td className={o.is_overdue ? "text-neg font-semibold" : ""}>{formatDate(o.due_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
    </Card>
  );
}

function BuyersTab() {
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<Contact | undefined>();
  const { data, error, isLoading } = useContacts("BUYER");
  return (
    <Card padded={false}>
      <div className="flex justify-end p-5"><button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> New buyer</button></div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No buyers yet" /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Buyer</th><th>City</th><th className="text-right">Billed</th><th className="text-right">Received</th>
                <th className="text-right">Outstanding (SAR)</th><th className="text-right">Credit limit</th><th /></tr></thead>
              <tbody>
                {data.results.map((b) => (
                  <tr key={b.id}>
                    <td><Link className="link" href={`/dashboard/sales/buyer/${b.id}`}>{b.full_name}</Link>{b.company_name && <span className="block text-xs text-muted">{b.company_name}</span>}</td>
                    <td>{b.city || "—"}</td>
                    <td className="text-right font-mono">{formatNumber(b.ledger.charged)}</td>
                    <td className="text-right font-mono">{formatNumber(b.ledger.paid)}</td>
                    <td className={`text-right font-mono font-semibold ${b.ledger.balance > 0 ? "text-neg" : ""}`}>{formatNumber(b.ledger.balance)}</td>
                    <td className="text-right font-mono">{b.buyer_credit_limit ? formatNumber(b.buyer_credit_limit) : "—"}</td>
                    <td className="text-right">{b.ledger.balance > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setPaying(b)}>Receive</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <ContactFormModal open={creating} onClose={() => setCreating(false)} defaultType="BUYER" />
      <BuyerPaymentModal open={!!paying} onClose={() => setPaying(undefined)} buyer={paying} />
    </Card>
  );
}

function PaymentsTab() {
  const [page, setPage] = useState(1);
  const { data, error, isLoading } = usePayments({ page });
  return (
    <Card padded={false}>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No payments received yet" /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Invoice</th><th>Buyer</th><th>Method</th><th>Reference</th><th className="text-right">Amount</th></tr></thead>
              <tbody>
                {data.results.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.payment_date)}</td>
                    <td><Link className="link font-mono" href={`/dashboard/sales/invoice/${p.order}`}>{p.order_number}</Link></td>
                    <td>{p.buyer_name}</td>
                    <td>{PAYMENT_METHODS.find((m) => m.value === p.payment_method)?.label}</td>
                    <td>{p.reference_number || "—"}</td>
                    <td className="text-right font-mono">{formatMoney(p.amount, p.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
    </Card>
  );
}

/* ── New invoice ──────────────────────────────────────── */
interface Line { variant_id: string; quantity: string; unit_price: string; variant?: Variant }

function InvoiceModal(props: { open: boolean; onClose: () => void; defaultBuyer?: string }) {
  return props.open ? <InvoiceForm {...props} /> : null;
}

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function InvoiceForm({ open, onClose, defaultBuyer }: { open: boolean; onClose: () => void; defaultBuyer?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [buyerId, setBuyerId] = useState(defaultBuyer ?? "");
  const { data: buyer } = useContact(buyerId || null);
  const [lines, setLines] = useState<Line[]>([{ variant_id: "", quantity: "", unit_price: "" }]);
  const [form, setForm] = useState({ order_date: todayISO(), due_date: "", discount: "", delivery: "", upfront: "", method: "CASH", notes: "" });
  const [smartSkip, setSmartSkip] = useState(true);
  const [override, setOverride] = useState(false);
  const [previewState, setPreviewState] = useState<{ key: string; rows: AllocationPreview[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [newBuyer, setNewBuyer] = useState(false);
  const [idempotencyKey] = useState(newKey);

  const subtotal = lines.reduce((t, l) => t + (Number(l.quantity) || 0) * (l.unit_price === "" ? l.variant?.effective_price ?? 0 : Number(l.unit_price)), 0);
  const total = subtotal - (Number(form.discount) || 0) + (Number(form.delivery) || 0);
  const linesValid = lines.every((l) => l.variant_id && Number.isInteger(Number(l.quantity)) && Number(l.quantity) >= 1);
  const projected = (buyer?.ledger.balance ?? 0) + total - (Number(form.upfront) || 0);
  const overLimit = !!buyer && buyer.buyer_credit_limit > 0 && projected > buyer.buyer_credit_limit;

  const lineKey = useMemo(() => JSON.stringify(lines.map((l) => [l.variant_id, l.quantity]).concat([[String(smartSkip)]])), [lines, smartSkip]);
  useEffect(() => {
    if (!open || !linesValid) return;
    const t = setTimeout(async () => {
      try {
        const rows = await OrdersAPI.previewAllocation(lines.map((l) => ({ variant_id: l.variant_id, quantity: Number(l.quantity) })), smartSkip);
        setPreviewState({ key: lineKey, rows });
      } catch { setPreviewState(null); }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey, open]);
  const preview = previewState?.key === lineKey ? previewState.rows : null;

  const shortfall = preview?.some((p) => p.shortfall > 0);

  const reset = () => {
    setLines([{ variant_id: "", quantity: "", unit_price: "" }]);
    setForm({ order_date: todayISO(), due_date: "", discount: "", delivery: "", upfront: "", method: "CASH", notes: "" });
    setOverride(false); setPreviewState(null);
  };

  const submit = async () => {
    setBusy(true);
    try {
      const order = await OrdersAPI.createInvoice({
        buyer_id: buyerId,
        items: lines.map((l) => ({ variant_id: l.variant_id, quantity: Number(l.quantity), unit_price: l.unit_price === "" ? null : Number(l.unit_price) })),
        order_date: form.order_date, due_date: form.due_date || null, discount_amount: Number(form.discount) || 0,
        shipping_charge: Number(form.delivery) || 0, upfront_payment: Number(form.upfront) || 0, payment_method: form.method as never,
        allow_smart_skip: smartSkip, override_credit_limit: override, notes: form.notes, idempotency_key: idempotencyKey,
      });
      toast.success("Invoice created", `${order.order_number}${order.smart_skip_applied ? " · Smart Skip applied" : ""}`);
      void refreshKeys("/orders/", "/inventory/", "/records/", "/finance/", "/reports/", "/core/", "/predictions/");
      reset();
      onClose();
      router.push(`/dashboard/sales/invoice/${order.id}`);
    } catch (e) { toast.error("Could not create invoice", errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="New sales invoice" size="xl" footer={<>
      <span className="mr-auto self-center text-sm" style={{ color: "var(--text-secondary)" }}>Total <b className="font-mono">{formatMoney(total, "SAR")}</b></span>
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary btn-sm" disabled={busy || !buyerId || !linesValid || !!shortfall || total < 0 || (overLimit && !override)
        || (Number(form.upfront) || 0) > total} onClick={submit}>Create invoice</button>
    </>}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <ContactSelect type="BUYER" label="Buyer" value={buyerId} required onChange={(id) => setBuyerId(id)} />
          <button className="link mt-1 text-xs" onClick={() => setNewBuyer(true)}>+ Add a new buyer</button>
        </div>
        <div className="text-sm" style={{ color: "var(--text-secondary)" }}>
          {buyer && <>Outstanding: <b className="font-mono">{formatMoney(buyer.ledger.balance, "SAR")}</b>
            <br />Credit limit: <b className="font-mono">{buyer.buyer_credit_limit ? formatMoney(buyer.buyer_credit_limit, "SAR") : "none"}</b></>}
        </div>
      </div>

      <h4 className="mb-2 mt-5 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Items (dozens)</h4>
      <div className="space-y-2">
        {lines.map((line, i) => {
          const p = preview?.find((x) => x.variant_id === line.variant_id);
          return (
            <div key={i} className="grid grid-cols-1 items-end gap-2 md:grid-cols-[1fr_100px_140px_auto]">
              <VariantSelect label={i === 0 ? "Product variant" : " "} value={line.variant_id}
                filter={(v) => v.stock_quantity > 0 || v.id === line.variant_id}
                onChange={(id, v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, variant_id: id, variant: v } : l)))} />
              <TextInput label={i === 0 ? "Dozens" : " "} type="number" min={1} step={1} value={line.quantity}
                onChange={(q) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, quantity: q } : l)))} />
              <TextInput label={i === 0 ? "Price (SAR/dz)" : " "} type="number" min={0} step="0.01" value={line.unit_price}
                placeholder={line.variant ? String(line.variant.effective_price) : ""}
                onChange={(v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, unit_price: v } : l)))} />
              <button className="btn btn-ghost btn-sm mb-0.5" disabled={lines.length === 1} aria-label="Remove line"
                onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>✕</button>
              {p && (
                <p className={`text-xs md:col-span-4 ${p.shortfall ? "text-neg" : ""}`} style={p.shortfall ? undefined : { color: "var(--text-tertiary)" }}>
                  {p.shortfall ? `Short by ${p.shortfall} dz. ` : ""}
                  From KSA {p.from_ksa} dz{p.from_transit ? ` · in transit ${p.from_transit} dz` : ""}{p.from_pk ? ` · Pakistan ${p.from_pk} dz` : ""}
                  {p.smart_skip && <Badge tone="violet">Smart Skip</Badge>}
                </p>
              )}
            </div>
          );
        })}
        <button className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => [...ls, { variant_id: "", quantity: "", unit_price: "" }])}><Plus size={14} /> Add item</button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-4">
        <TextInput label="Invoice date" type="date" value={form.order_date} max={todayISO()} onChange={(v) => setForm({ ...form, order_date: v })} />
        <TextInput label="Due date" type="date" value={form.due_date} min={form.order_date} onChange={(v) => setForm({ ...form, due_date: v })} hint="Empty = default credit days" />
        <TextInput label="Discount (SAR)" type="number" min={0} step="0.01" value={form.discount} onChange={(v) => setForm({ ...form, discount: v })} />
        <TextInput label="Delivery charge (SAR)" type="number" min={0} step="0.01" value={form.delivery} onChange={(v) => setForm({ ...form, delivery: v })} />
        <TextInput label="Upfront payment (SAR)" type="number" min={0} step="0.01" value={form.upfront} onChange={(v) => setForm({ ...form, upfront: v })} />
        <SelectInput label="Payment method" value={form.method} onChange={(v) => setForm({ ...form, method: v })} options={PAYMENT_METHODS} />
        <div className="space-y-2 md:col-span-2">
          <Checkbox label="Smart Skip" hint="If KSA stock is short, fulfil from In Transit, then Pakistan." checked={smartSkip} onChange={setSmartSkip} />
          {overLimit && <Checkbox label={`Override credit limit (balance would be ${formatMoney(projected, "SAR")})`} checked={override} onChange={setOverride} />}
        </div>
      </div>
      <div className="mt-4"><TextArea label="Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={2} /></div>
      <ContactFormModal open={newBuyer} onClose={() => setNewBuyer(false)} defaultType="BUYER"
        onSaved={(c) => setBuyerId(c.id)} />
    </Modal>
  );
}
