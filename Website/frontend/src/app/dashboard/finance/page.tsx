"use client";

import { FileDown, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ExportButton } from "@/components/export-button";
import { SalesmanEntryModal, SupplierPaymentModal, SupplierPurchaseModal, refreshKeys } from "@/components/forms";
import { ContactSelect } from "@/components/pickers";
import { useToast } from "@/components/toast";
import {
  Badge, Card, ConfirmDialog, EmptyState, ErrorState, Modal, PageHeader, Pager, ReasonDialog, Segmented, SelectInput, Spinner,
  StatCard, Tabs, TextArea, TextInput,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { Expense, Loan } from "@/lib/api-contracts";
import { formatDate, formatMoney, formatNumber, todayISO } from "@/lib/currency";
import { downloadPdf } from "@/lib/export-utils";
import { FinanceAPI } from "@/lib/finance-api";
import { useExpenses, useLoans, useProfitLoss, useSalesmanEntries, useSupplierPayments, useSupplierPurchases } from "@/lib/hooks";

type Period = "month" | "quarter" | "year" | "all";
type Tab = "expenses" | "purchases" | "supplierPayments" | "salesmen" | "lending";

const EXPENSE_CATEGORIES = [
  { value: "RAW_MATERIAL", label: "Raw material (not via supplier ledger)" }, { value: "LABOR", label: "Labour (non piece-rate)" },
  { value: "SHIPPING", label: "Shipping / customs" }, { value: "RENT", label: "Rent" }, { value: "UTILITIES", label: "Utilities" },
  { value: "MARKETING", label: "Marketing" }, { value: "MAINTENANCE", label: "Maintenance" }, { value: "OTHER", label: "Other" },
];

export default function FinancePage() {
  const [period, setPeriod] = useState<Period>("month");
  const [tab, setTab] = useState<Tab>("expenses");
  const toast = useToast();
  const { data: pl, error, isLoading, mutate } = useProfitLoss({ period });

  return (
    <>
      <PageHeader title="Finance" subtitle="Profit & loss from every cost source, plus expenses and ledgers."
        actions={<>
          <Segmented value={period} onChange={setPeriod} options={[
            { value: "month", label: "30 days" }, { value: "quarter", label: "90 days" }, { value: "year", label: "12 months" }, { value: "all", label: "All time" }]} />
          <button className="btn btn-ghost btn-sm" onClick={() => downloadPdf("profit-loss/", "profit_and_loss.pdf", { period }).catch((e) => toast.error("Download failed", errorMessage(e)))}>
            <FileDown size={14} /> P&L PDF
          </button>
        </>} />

      {error ? <ErrorState error={error} onRetry={() => mutate()} /> : isLoading && !pl ? <Spinner /> : pl && (
        <>
          {!pl.rate_configured && (
            <div className="callout callout-warning mb-5">
              SAR amounts cannot be combined with PKR costs until the exchange rate is set. <Link className="link" href="/dashboard/settings">Open Settings</Link>.
            </div>
          )}
          <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Revenue" value={formatMoney(pl.revenue_sar, "SAR")} hint={pl.revenue_pkr !== null ? formatMoney(pl.revenue_pkr, "PKR") : undefined} tone="blue" />
            <StatCard label="Total costs" value={formatMoney(pl.total_costs_pkr, "PKR")} tone="amber" />
            <StatCard label="Net profit" value={formatMoney(pl.net_profit_pkr, "PKR")} tone={(pl.net_profit_pkr ?? 0) >= 0 ? "emerald" : "rose"}
              hint={pl.net_margin_percent !== null ? `${pl.net_margin_percent}% margin` : undefined} />
            <StatCard label="Sold" value={`${formatNumber(pl.dozens_sold)} dz`} tone="violet" hint={`${pl.orders_count} invoices`} />
          </div>
          <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card title="Profit & loss" padded={false} className="lg:col-span-2">
              <table className="data-table">
                <thead><tr><th>Line</th><th className="text-right">Amount</th><th className="text-right">In PKR</th></tr></thead>
                <tbody>
                  <tr><td className="font-semibold">Sales revenue</td><td className="text-right font-mono">{formatMoney(pl.revenue_sar, "SAR")}</td>
                    <td className="text-right font-mono">{formatMoney(pl.revenue_pkr, "PKR")}</td></tr>
                  {pl.costs.map((c) => (
                    <tr key={c.key}><td className="pl-8">{c.label}</td><td className="text-right font-mono">{formatMoney(c.amount, c.currency)}</td>
                      <td className="text-right font-mono text-neg">{c.amount_pkr ? `(${formatMoney(c.amount_pkr, "PKR")})` : formatMoney(c.amount_pkr, "PKR")}</td></tr>
                  ))}
                  <tr><td className="font-semibold">Net profit</td><td /><td className={`text-right font-mono font-bold ${(pl.net_profit_pkr ?? 0) >= 0 ? "text-pos" : "text-neg"}`}>{formatMoney(pl.net_profit_pkr, "PKR")}</td></tr>
                </tbody>
              </table>
              {pl.rate_configured && <p className="px-5 py-3 text-xs text-muted">Converted at 1 SAR = {pl.exchange_rate_sar_to_pkr} PKR.</p>}
            </Card>
            <Card title="Cash moved in period">
              <dl className="space-y-3 text-sm">
                {[["Received from buyers", formatMoney(pl.cash.received_from_buyers_sar, "SAR")], ["Paid to workers", formatMoney(pl.cash.paid_to_workers_pkr, "PKR")],
                  ["Paid to suppliers", formatMoney(pl.cash.paid_to_suppliers_pkr, "PKR")], ["Paid to salesmen", formatMoney(pl.cash.paid_to_salesmen_sar, "SAR")]].map(([k, v]) => (
                  <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="font-mono" style={{ color: "var(--text-primary)" }}>{v}</dd></div>
                ))}
              </dl>
            </Card>
          </div>
        </>
      )}

      <Tabs value={tab} onChange={setTab} tabs={[
        { value: "expenses", label: "Other expenses" }, { value: "purchases", label: "Supplier purchases" },
        { value: "supplierPayments", label: "Supplier payments" }, { value: "salesmen", label: "Salesman ledger" }, { value: "lending", label: "Loans" },
      ]} />
      {tab === "expenses" && <ExpensesTab />}
      {tab === "purchases" && <PurchasesTab />}
      {tab === "supplierPayments" && <SupplierPaymentsTab />}
      {tab === "salesmen" && <SalesmenTab />}
      {tab === "lending" && <LendingTab />}
    </>
  );
}

const refreshFinance = () => refreshKeys("/finance/", "/records/", "/reports/", "/core/", "/inventory/");

function VoidButton({ onVoid, label }: { onVoid: (reason: string) => Promise<unknown>; label: string }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Void</button>
      <ReasonDialog open={open} title={`Void ${label}`} confirmLabel="Void" message="The record stays in the audit log but no longer counts in balances or reports."
        onCancel={() => setOpen(false)}
        onConfirm={async (reason) => {
          try { await onVoid(reason); toast.success("Voided"); setOpen(false); void refreshFinance(); }
          catch (e) { toast.error("Could not void", errorMessage(e)); }
        }} />
    </>
  );
}

function ExpensesTab() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("");
  const { data, error, isLoading } = useExpenses({ page, category });
  const [editing, setEditing] = useState<Partial<Expense> | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      const payload = { title: editing.title, category: editing.category, amount: Number(editing.amount), currency: editing.currency,
        expense_date: editing.expense_date, vendor_name: editing.vendor_name ?? "", receipt_reference: editing.receipt_reference ?? "", notes: editing.notes ?? "" };
      if (editing.id) await FinanceAPI.updateExpense(editing.id, payload);
      else await FinanceAPI.createExpense(payload);
      toast.success("Expense saved");
      setEditing(null);
      void refreshFinance();
    } catch (e) { toast.error("Could not save expense", errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <select className="input-field input-sm w-56" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} aria-label="Category">
            <option value="">All categories</option>{EXPENSE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <ExportButton kind="expenses" />
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setEditing({ currency: "PKR", category: "UTILITIES", expense_date: todayISO() })}><Plus size={14} /> New expense</button>
      </div>
      <p className="callout mx-5 mb-4">Worker wages, supplier purchases, salesman costs and shipment transport are added automatically from their own modules. Record only other costs here.</p>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner /> : !data?.results.length ? <EmptyState title="No expenses" /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Vendor</th><th className="text-right">Amount</th><th /></tr></thead>
          <tbody>{data.results.map((e) => (
            <tr key={e.id}>
              <td>{formatDate(e.expense_date)}</td><td>{e.title}</td><td>{e.category_display}</td><td>{e.vendor_name || "—"}</td>
              <td className="text-right font-mono">{formatMoney(e.amount, e.currency)}</td>
              <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setEditing(e)}>Edit</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setDeleting(e)}>Delete</button></td>
            </tr>))}</tbody>
        </table></div>
      )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit expense" : "New expense"} footer={<>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={busy || !editing?.title || !(Number(editing?.amount) > 0) || !editing?.expense_date} onClick={save}>Save</button>
      </>}>
        {editing && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput label="Title" value={editing.title ?? ""} onChange={(v) => setEditing({ ...editing, title: v })} required className="sm:col-span-2" />
          <SelectInput label="Category" value={editing.category ?? ""} onChange={(v) => setEditing({ ...editing, category: v })} options={EXPENSE_CATEGORIES} />
          <TextInput label="Date" type="date" max={todayISO()} value={editing.expense_date ?? ""} onChange={(v) => setEditing({ ...editing, expense_date: v })} />
          <TextInput label="Amount" type="number" min={0.01} step="0.01" value={editing.amount ?? ""} onChange={(v) => setEditing({ ...editing, amount: Number(v) })} required />
          <SelectInput label="Currency" value={editing.currency ?? "PKR"} onChange={(v) => setEditing({ ...editing, currency: v as "PKR" | "SAR" })}
            options={[{ value: "PKR", label: "PKR" }, { value: "SAR", label: "SAR" }]} />
          <TextInput label="Vendor" value={editing.vendor_name ?? ""} onChange={(v) => setEditing({ ...editing, vendor_name: v })} />
          <TextInput label="Receipt #" value={editing.receipt_reference ?? ""} onChange={(v) => setEditing({ ...editing, receipt_reference: v })} />
          <div className="sm:col-span-2"><TextArea label="Notes" value={editing.notes ?? ""} onChange={(v) => setEditing({ ...editing, notes: v })} rows={2} /></div>
        </div>}
      </Modal>
      <ConfirmDialog open={!!deleting} title="Delete expense" confirmLabel="Delete" message={`Remove "${deleting?.title}" from the expense records?`}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try { await FinanceAPI.deleteExpense(deleting.id); toast.success("Expense deleted"); setDeleting(null); void refreshFinance(); }
          catch (e) { toast.error("Could not delete", errorMessage(e)); }
        }} />
    </Card>
  );
}

function PurchasesTab() {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const { data, error, isLoading } = useSupplierPurchases({ page });
  return (
    <Card padded={false}>
      <div className="flex justify-end p-5"><button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><Plus size={14} /> Record purchase</button></div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner /> : !data?.results.length ? <EmptyState title="No supplier purchases" /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Date</th><th>Supplier</th><th>Description</th><th>Material</th><th className="text-right">Amount (PKR)</th><th /></tr></thead>
          <tbody>{data.results.map((p) => (
            <tr key={p.id}>
              <td>{formatDate(p.purchase_date)}</td><td><Link className="link" href={`/dashboard/records/${p.supplier}`}>{p.supplier_name}</Link></td>
              <td>{p.description}</td><td>{p.raw_material_name ? `${p.raw_material_name} × ${formatNumber(p.quantity)}` : "—"}</td>
              <td className="text-right font-mono">{formatNumber(p.amount)}</td>
              <td className="text-right"><VoidButton label="purchase" onVoid={(r) => FinanceAPI.voidPurchase(p.id, r)} /></td>
            </tr>))}</tbody>
        </table></div>
      )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
      <SupplierPurchaseModal open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

function SupplierPaymentsTab() {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const { data, error, isLoading } = useSupplierPayments({ page });
  return (
    <Card padded={false}>
      <div className="flex justify-end p-5"><button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><Plus size={14} /> Pay supplier</button></div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner /> : !data?.results.length ? <EmptyState title="No supplier payments" /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Date</th><th>Supplier</th><th>Method</th><th>Reference</th><th className="text-right">Amount (PKR)</th><th /></tr></thead>
          <tbody>{data.results.map((p) => (
            <tr key={p.id}>
              <td>{formatDate(p.payment_date)}</td><td><Link className="link" href={`/dashboard/records/${p.supplier}`}>{p.supplier_name}</Link></td>
              <td>{p.payment_method.toLowerCase()}</td><td>{p.reference_number || "—"}</td><td className="text-right font-mono">{formatNumber(p.amount)}</td>
              <td className="text-right"><VoidButton label="payment" onVoid={(r) => FinanceAPI.voidSupplierPayment(p.id, r)} /></td>
            </tr>))}</tbody>
        </table></div>
      )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
      <SupplierPaymentModal open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

function SalesmenTab() {
  const [kind, setKind] = useState<"SALARY" | "EXPENSE" | "PAYMENT" | null>(null);
  const [page, setPage] = useState(1);
  const { data, error, isLoading } = useSalesmanEntries({ page });
  return (
    <Card padded={false}>
      <div className="flex flex-wrap justify-end gap-2 p-5">
        <button className="btn btn-ghost btn-sm" onClick={() => setKind("SALARY")}><Plus size={14} /> Post salary</button>
        <button className="btn btn-ghost btn-sm" onClick={() => setKind("EXPENSE")}><Plus size={14} /> Expense</button>
        <button className="btn btn-primary btn-sm" onClick={() => setKind("PAYMENT")}><Plus size={14} /> Pay salesman</button>
      </div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner /> : !data?.results.length ? <EmptyState title="No salesman entries" /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Date</th><th>Salesman</th><th>Type</th><th>Details</th><th className="text-right">Amount (SAR)</th><th /></tr></thead>
          <tbody>{data.results.map((e) => (
            <tr key={e.id}>
              <td>{formatDate(e.entry_date)}</td><td><Link className="link" href={`/dashboard/records/${e.salesman}`}>{e.salesman_name}</Link></td>
              <td><Badge tone={e.entry_type === "PAYMENT" ? "emerald" : e.entry_type === "SALARY" ? "blue" : "amber"}>{e.entry_type_display}</Badge></td>
              <td>{e.entry_type === "SALARY" ? e.salary_month : [e.expense_category.toLowerCase(), e.description].filter(Boolean).join(" · ")}</td>
              <td className="text-right font-mono">{formatNumber(e.amount)}</td>
              <td className="text-right"><VoidButton label="entry" onVoid={(r) => FinanceAPI.voidSalesmanEntry(e.id, r)} /></td>
            </tr>))}</tbody>
        </table></div>
      )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
      {kind && <SalesmanEntryModal open onClose={() => setKind(null)} kind={kind} />}
    </Card>
  );
}

function LendingTab() {
  const toast = useToast();
  const { data, error, isLoading } = useLoans();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ contact: "", borrower: "", amount: "", currency: "PKR", date: todayISO(), due: "", notes: "" });
  const [repaying, setRepaying] = useState<Loan | null>(null);
  const [amount, setAmount] = useState("");
  const [writingOff, setWritingOff] = useState<Loan | null>(null);
  const done = () => void refreshKeys("/finance/lending");

  return (
    <Card padded={false}>
      <div className="flex justify-end p-5"><button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> New loan</button></div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner /> : !data?.results.length ? <EmptyState title="No loans recorded" /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Date</th><th>Borrower</th><th>Due</th><th className="text-right">Amount</th><th className="text-right">Repaid</th>
            <th className="text-right">Remaining</th><th>Status</th><th /></tr></thead>
          <tbody>{data.results.map((l) => (
            <tr key={l.id}>
              <td>{formatDate(l.lending_date)}</td><td>{l.buyer_name}</td><td>{formatDate(l.due_date)}</td>
              <td className="text-right font-mono">{formatMoney(l.total_amount, l.currency)}</td>
              <td className="text-right font-mono">{formatMoney(l.amount_repaid, l.currency)}</td>
              <td className="text-right font-mono">{formatMoney(l.balance_remaining, l.currency)}</td>
              <td><Badge tone={l.status === "SETTLED" ? "emerald" : l.status === "WRITTEN_OFF" ? "gray" : "amber"}>{l.status.replace("_", " ").toLowerCase()}</Badge></td>
              <td className="text-right">{(l.status === "ACTIVE" || l.status === "PARTIAL") && <>
                <button className="btn btn-ghost btn-sm" onClick={() => { setAmount(""); setRepaying(l); }}>Repay</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setWritingOff(l)}>Write off</button></>}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New loan" footer={<>
        <button className="btn btn-ghost btn-sm" onClick={() => setCreating(false)}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={!(Number(form.amount) > 0) || (!form.contact && !form.borrower.trim())} onClick={async () => {
          try {
            await FinanceAPI.createLoan({ contact: form.contact || null, buyer_name: form.borrower || undefined, total_amount: Number(form.amount),
              currency: form.currency as "PKR" | "SAR", lending_date: form.date, due_date: form.due || null, notes: form.notes });
            toast.success("Loan recorded"); setCreating(false); done();
          } catch (e) { toast.error("Could not save loan", errorMessage(e)); }
        }}>Save</button>
      </>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ContactSelect type={["BUYER", "WORKER", "SALESMAN", "SUPPLIER", "EXT_SELLER"]} label="Contact (optional)" value={form.contact} onChange={(id) => setForm({ ...form, contact: id })} />
          <TextInput label="Or borrower name" value={form.borrower} onChange={(v) => setForm({ ...form, borrower: v })} />
          <TextInput label="Amount" type="number" min={0.01} step="0.01" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} required />
          <SelectInput label="Currency" value={form.currency} onChange={(v) => setForm({ ...form, currency: v })} options={[{ value: "PKR", label: "PKR" }, { value: "SAR", label: "SAR" }]} />
          <TextInput label="Date" type="date" max={todayISO()} value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
          <TextInput label="Due date" type="date" min={form.date} value={form.due} onChange={(v) => setForm({ ...form, due: v })} />
        </div>
        <div className="mt-4"><TextArea label="Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={2} /></div>
      </Modal>
      <Modal open={!!repaying} onClose={() => setRepaying(null)} title={`Repayment from ${repaying?.buyer_name ?? ""}`} size="sm" footer={<>
        <button className="btn btn-ghost btn-sm" onClick={() => setRepaying(null)}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={!(Number(amount) > 0) || Number(amount) > (repaying?.balance_remaining ?? 0)} onClick={async () => {
          if (!repaying) return;
          try { await FinanceAPI.repayLoan(repaying.id, Number(amount)); toast.success("Repayment recorded"); setRepaying(null); done(); }
          catch (e) { toast.error("Could not record repayment", errorMessage(e)); }
        }}>Save</button>
      </>}>
        <TextInput label={`Amount (${repaying?.currency ?? ""})`} type="number" min={0.01} step="0.01" value={amount} onChange={setAmount}
          hint={repaying ? `Remaining ${formatMoney(repaying.balance_remaining, repaying.currency)}` : undefined} />
      </Modal>
      <ReasonDialog open={!!writingOff} title="Write off loan" confirmLabel="Write off" message="The remaining balance will no longer be expected."
        onCancel={() => setWritingOff(null)}
        onConfirm={async (reason) => {
          if (!writingOff) return;
          try { await FinanceAPI.writeOffLoan(writingOff.id, reason); toast.success("Loan written off"); setWritingOff(null); done(); }
          catch (e) { toast.error("Could not write off", errorMessage(e)); }
        }} />
    </Card>
  );
}
