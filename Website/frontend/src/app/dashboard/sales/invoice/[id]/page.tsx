"use client";

import { Banknote, FileDown, Zap } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { refreshKeys } from "@/components/forms";
import { PAYMENT_METHODS } from "@/components/pickers";
import { useToast } from "@/components/toast";
import {
  Badge, Card, ConfirmDialog, ErrorState, Modal, PageHeader, ReasonDialog, SelectInput, Spinner, StatCard, TextArea, TextInput,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { OrderStatus, Payment } from "@/lib/api-contracts";
import { formatDate, formatDateTime, formatMoney, todayISO } from "@/lib/currency";
import { downloadPdf } from "@/lib/export-utils";
import { useOrder } from "@/lib/hooks";
import { OrdersAPI } from "@/lib/orders-api";
import { NEXT_STATUSES, ORDER_STATUS_TONE, PAYMENT_STATUS_TONE } from "@/lib/status";

const LOCATION_LABEL = { KSA: "KSA Ready", TRANSIT: "In Transit", PK: "Pakistan" } as const;
const refresh = () => refreshKeys("/orders/", "/inventory/", "/records/", "/finance/", "/reports/", "/core/", "/predictions/");

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data: order, error, isLoading, mutate } = useOrder(id);
  const [paying, setPaying] = useState(false);
  const [nextStatus, setNextStatus] = useState<OrderStatus | null>(null);
  const [voiding, setVoiding] = useState<Payment | null>(null);
  const [editNotes, setEditNotes] = useState(false);

  if (isLoading && !order) return <Spinner />;
  if (error || !order) return <ErrorState error={error ?? new Error("Invoice not found.")} onRetry={() => mutate()} />;

  const cur = order.currency;
  const active = ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"].includes(order.status);

  return (
    <>
      <PageHeader back={{ href: "/dashboard/sales", label: "Sales" }}
        title={<span className="flex items-center gap-3">{order.order_number}
          <Badge tone={ORDER_STATUS_TONE[order.status]}>{order.status.toLowerCase()}</Badge>
          <Badge tone={PAYMENT_STATUS_TONE[order.payment_status]}>{order.payment_status.toLowerCase()}</Badge>
          {order.smart_skip_applied && <Badge tone="violet"><Zap size={12} /> Smart Skip</Badge>}
        </span>}
        subtitle={<>{order.buyer ? <Link className="link" href={`/dashboard/sales/buyer/${order.buyer}`}>{order.buyer_name}</Link> : order.buyer_name}
          {" · "}Invoice date {formatDate(order.order_date)} · Due {formatDate(order.due_date)}{order.is_overdue && <span className="text-neg"> (overdue)</span>}</>}
        actions={<>
          <button className="btn btn-ghost btn-sm" onClick={() => downloadPdf(`invoice/${order.id}/`, `invoice_${order.order_number}.pdf`).catch((e) => toast.error("Download failed", errorMessage(e)))}>
            <FileDown size={14} /> PDF
          </button>
          {active && order.balance_due > 0 && <button className="btn btn-primary btn-sm" onClick={() => setPaying(true)}><Banknote size={14} /> Record payment</button>}
          {(NEXT_STATUSES[order.status] ?? []).map((s) => (
            <button key={s} className={`btn btn-sm ${s === "CANCELLED" || s === "RETURNED" ? "btn-ghost text-neg" : "btn-ghost"}`} onClick={() => setNextStatus(s)}>
              {s === "CANCELLED" ? "Cancel" : s === "RETURNED" ? "Mark returned" : `Mark ${s.toLowerCase()}`}
            </button>
          ))}
        </>} />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Invoice total" value={formatMoney(order.total_amount, cur)} tone="blue" hint={`${order.total_quantity} dozens`} />
        <StatCard label="Paid" value={formatMoney(order.amount_paid, cur)} tone="emerald" />
        <StatCard label="Balance due" value={formatMoney(order.balance_due, cur)} tone={order.balance_due > 0 ? "rose" : "emerald"} />
        <StatCard label="Created by" value={order.created_by_name} tone="violet" hint={formatDateTime(order.created_at)} />
      </div>

      <Card title="Items" padded={false} className="mb-5">
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Product</th><th>SKU</th><th>Size / colour</th><th className="text-right">Dozens</th><th className="text-right">Price</th>
              <th className="text-right">Line total</th><th>Fulfilled from</th></tr></thead>
            <tbody>
              {order.items.map((it) => (
                <tr key={it.id}>
                  <td><Link className="link" href={`/dashboard/inventory/product/${it.product_id}`}>{it.product_name}</Link></td>
                  <td className="font-mono">{it.variant_sku}</td><td>{it.size} / {it.color}</td>
                  <td className="text-right font-mono">{it.quantity}</td>
                  <td className="text-right font-mono">{formatMoney(it.unit_price, cur)}</td>
                  <td className="text-right font-mono">{formatMoney(it.line_total, cur)}</td>
                  <td className="wrap text-xs">{it.allocations.map((a, i) => (
                    <span key={i} className="mr-2 inline-block">{LOCATION_LABEL[a.location]} {a.quantity} dz{a.batch_number ? ` (${a.batch_number})` : ""}</span>))}</td>
                </tr>
              ))}
              <tr><td colSpan={5} className="text-right text-muted">Subtotal</td><td className="text-right font-mono">{formatMoney(order.subtotal, cur)}</td><td /></tr>
              {order.discount_amount > 0 && <tr><td colSpan={5} className="text-right text-muted">Discount</td><td className="text-right font-mono">− {formatMoney(order.discount_amount, cur)}</td><td /></tr>}
              {order.shipping_charge > 0 && <tr><td colSpan={5} className="text-right text-muted">Delivery charge</td><td className="text-right font-mono">{formatMoney(order.shipping_charge, cur)}</td><td /></tr>}
              <tr><td colSpan={5} className="text-right font-semibold">Total</td><td className="text-right font-mono font-bold">{formatMoney(order.total_amount, cur)}</td><td /></tr>
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Payments" padded={false} className="lg:col-span-2">
          {order.payments.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No payments recorded.</p> : (
            <table className="data-table">
              <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Received by</th><th className="text-right">Amount</th><th /></tr></thead>
              <tbody>{order.payments.map((p) => (
                <tr key={p.id}>
                  <td>{formatDate(p.payment_date)}</td><td>{PAYMENT_METHODS.find((m) => m.value === p.payment_method)?.label}</td>
                  <td>{p.reference_number || "—"}</td><td>{p.received_by_name}</td>
                  <td className="text-right font-mono">{formatMoney(p.amount, cur)}</td>
                  <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setVoiding(p)}>Void</button></td>
                </tr>))}</tbody>
            </table>
          )}
        </Card>
        <div className="space-y-5">
          <Card title="Notes" actions={<button className="btn btn-ghost btn-sm" onClick={() => setEditNotes(true)}>Edit</button>}>
            <p className="whitespace-pre-wrap text-sm" style={{ color: "var(--text-secondary)" }}>{order.notes || "—"}</p>
            {order.expected_delivery && <p className="mt-2 text-xs text-muted">Expected delivery {formatDate(order.expected_delivery)}</p>}
            {order.delivered_date && <p className="mt-1 text-xs text-muted">Delivered {formatDate(order.delivered_date)}</p>}
          </Card>
          <Card title="History">
            <ol className="space-y-2 text-sm">
              {order.status_history.map((h) => (
                <li key={h.id}>
                  <b style={{ color: "var(--text-primary)" }}>{h.from_status ? `${h.from_status.toLowerCase()} → ` : ""}{h.to_status.toLowerCase()}</b>
                  <span className="block text-xs text-muted">{formatDateTime(h.timestamp)} · {h.changed_by_name}{h.notes ? ` · ${h.notes}` : ""}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <PaymentModal open={paying} onClose={() => setPaying(false)} orderId={order.id} balance={order.balance_due} currency={cur} onSaved={() => { void mutate(); void refresh(); }} />
      <StatusDialog status={nextStatus} hasPayments={order.payments.length > 0} onClose={() => setNextStatus(null)}
        onConfirm={async (notes) => {
          if (!nextStatus) return;
          try {
            await OrdersAPI.changeStatus(order.id, nextStatus, notes);
            toast.success(`Invoice ${nextStatus.toLowerCase()}`);
            setNextStatus(null);
            void mutate(); void refresh();
          } catch (e) { toast.error("Could not update status", errorMessage(e)); }
        }} />
      <ReasonDialog open={!!voiding} title="Void payment" confirmLabel="Void payment"
        message={`The ${voiding ? formatMoney(voiding.amount, cur) : ""} payment will no longer count towards this invoice.`}
        onCancel={() => setVoiding(null)}
        onConfirm={async (reason) => {
          if (!voiding) return;
          try {
            await OrdersAPI.voidPayment(voiding.id, reason);
            toast.success("Payment voided");
            setVoiding(null);
            void mutate(); void refresh();
          } catch (e) { toast.error("Could not void payment", errorMessage(e)); }
        }} />
      <NotesModal open={editNotes} onClose={() => setEditNotes(false)} initial={{ notes: order.notes, due_date: order.due_date ?? "", expected_delivery: order.expected_delivery ?? "" }}
        minDue={order.order_date}
        onSave={async (data) => {
          try {
            await OrdersAPI.updateNotes(order.id, { notes: data.notes, due_date: data.due_date || null, expected_delivery: data.expected_delivery || null });
            toast.success("Invoice updated");
            setEditNotes(false);
            void mutate(); void refresh();
          } catch (e) { toast.error("Could not save", errorMessage(e)); }
        }} />
    </>
  );
}

function PaymentModal({ open, onClose, orderId, balance, currency, onSaved }: {
  open: boolean; onClose: () => void; orderId: string; balance: number; currency: string; onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ amount: "", date: todayISO(), method: "CASH", reference: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const amount = Number(form.amount);
  return (
    <Modal open={open} onClose={onClose} title="Record payment" size="sm" footer={<>
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary btn-sm" disabled={busy || !(amount > 0) || amount > balance} onClick={async () => {
        setBusy(true);
        try {
          await OrdersAPI.recordPayment(orderId, { amount, payment_date: form.date, payment_method: form.method as never, reference_number: form.reference, notes: form.notes });
          toast.success("Payment recorded");
          setForm({ amount: "", date: todayISO(), method: "CASH", reference: "", notes: "" });
          onSaved(); onClose();
        } catch (e) { toast.error("Could not record payment", errorMessage(e)); } finally { setBusy(false); }
      }}>Save</button>
    </>}>
      <div className="space-y-4">
        <TextInput label={`Amount (${currency})`} type="number" min={0.01} max={balance} step="0.01" value={form.amount}
          onChange={(v) => setForm({ ...form, amount: v })} hint={`Balance due ${formatMoney(balance, currency)}`} required autoFocus />
        <button className="link text-xs" onClick={() => setForm({ ...form, amount: String(balance) })}>Pay full balance</button>
        <SelectInput label="Method" value={form.method} onChange={(v) => setForm({ ...form, method: v })} options={PAYMENT_METHODS} />
        <TextInput label="Date" type="date" value={form.date} max={todayISO()} onChange={(v) => setForm({ ...form, date: v })} />
        <TextInput label="Reference" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} />
        <TextArea label="Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={2} />
      </div>
    </Modal>
  );
}

function StatusDialog({ status, hasPayments, onClose, onConfirm }: {
  status: OrderStatus | null; hasPayments: boolean; onClose: () => void; onConfirm: (notes: string) => Promise<void>;
}) {
  const destructive = status === "CANCELLED" || status === "RETURNED";
  const message = status === "CANCELLED"
    ? "Cancelling returns every dozen to the location it was taken from and removes the invoice from the buyer's balance."
    : status === "RETURNED" ? "The goods are put back into KSA Ready stock and the invoice is removed from the buyer's balance."
    : `The invoice will be marked as ${status?.toLowerCase()}.`;
  return (
    <ConfirmDialog open={!!status} title={`Mark invoice ${status?.toLowerCase() ?? ""}`} tone={destructive ? "danger" : "primary"}
      confirmLabel="Confirm" onCancel={onClose} onConfirm={() => onConfirm("")}
      message={<>{message}{destructive && hasPayments && <span className="mt-2 block text-neg">Void the recorded payments first.</span>}</>} />
  );
}

function NotesModal({ open, onClose, initial, minDue, onSave }: {
  open: boolean; onClose: () => void; initial: { notes: string; due_date: string; expected_delivery: string }; minDue: string;
  onSave: (d: { notes: string; due_date: string; expected_delivery: string }) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title="Edit invoice details" size="sm" footer={<>
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary btn-sm" disabled={busy} onClick={async () => { setBusy(true); try { await onSave(form); } finally { setBusy(false); } }}>Save</button>
    </>}>
      <div className="space-y-4">
        <TextInput label="Due date" type="date" min={minDue} value={form.due_date} onChange={(v) => setForm({ ...form, due_date: v })} />
        <TextInput label="Expected delivery" type="date" value={form.expected_delivery} onChange={(v) => setForm({ ...form, expected_delivery: v })} />
        <TextArea label="Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />
        <p className="text-xs text-muted">Items and amounts cannot be edited. Cancel the invoice and create a new one instead.</p>
      </div>
    </Modal>
  );
}
