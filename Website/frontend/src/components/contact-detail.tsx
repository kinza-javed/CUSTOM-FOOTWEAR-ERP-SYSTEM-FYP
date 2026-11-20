"use client";

import { Archive, Banknote, ClipboardList, FileDown, HandCoins, Pencil, Plus, ShoppingCart, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { errorMessage } from "@/lib/api";
import type { Contact } from "@/lib/api-contracts";
import { formatDate, formatMoney } from "@/lib/currency";
import { downloadFile } from "@/lib/export-utils";
import { useContact, useOrders, useStatement } from "@/lib/hooks";
import { RecordsAPI } from "@/lib/records-api";

import {
  BuyerPaymentModal, CONTACT_TYPES, ContactFormModal, ProductionLogModal, SalesmanEntryModal, SupplierPaymentModal,
  SupplierPurchaseModal, WorkerPaymentModal, refreshKeys,
} from "./forms";
import { useToast } from "./toast";
import { Badge, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Spinner, StatCard, TextInput } from "./ui";

type Dialog = null | "edit" | "archive" | "log" | "pay" | "advance" | "purchase" | "supplierPay" | "salary" | "expense"
  | "salesmanPay" | "buyerPay";

function balanceLabel(c: Contact) {
  if (c.contact_type === "BUYER") return c.ledger.balance > 0 ? "Buyer owes us" : c.ledger.balance < 0 ? "We owe buyer (credit)" : "Settled";
  return c.ledger.balance > 0 ? "We owe them" : c.ledger.balance < 0 ? "Paid in advance" : "Settled";
}

/** Profile, ledger statement and type-specific actions for any contact. */
export function ContactDetail({ id, back }: { id: string; back: { href: string; label: string } }) {
  const router = useRouter();
  const toast = useToast();
  const { data: contact, error, isLoading, mutate: reload } = useContact(id);
  const [range, setRange] = useState({ date_from: "", date_to: "" });
  const { data: statement, isLoading: loadingStatement } = useStatement(id, range);
  const { data: invoices } = useOrders({ buyer: id, page_size: 10 }, contact?.contact_type === "BUYER");
  const [dialog, setDialog] = useState<Dialog>(null);

  if (isLoading && !contact) return <Spinner />;
  if (error || !contact) return <ErrorState error={error ?? new Error("Contact not found.")} onRetry={() => reload()} />;

  const cur = contact.ledger.currency;
  const typeMeta = CONTACT_TYPES.find((t) => t.value === contact.contact_type);
  const close = () => setDialog(null);
  const rangeParams = Object.fromEntries(Object.entries(range).filter(([, v]) => v)) as Record<string, string>;

  const chargeLabel = { BUYER: "Total billed", WORKER: "Total earned", SALESMAN: "Salary + expenses", SUPPLIER: "Total purchased", EXT_SELLER: "Total purchased" }[contact.contact_type];

  return (
    <>
      <PageHeader back={back}
        title={<span className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: contact.avatar_color }}>{contact.initials}</span>
          {contact.full_name}
        </span>}
        subtitle={[typeMeta?.label, contact.company_name, contact.city, contact.phone_primary].filter(Boolean).join(" · ")}
        actions={<>
          {contact.contact_type === "WORKER" && <>
            <button className="btn btn-primary btn-sm" onClick={() => setDialog("log")}><ClipboardList size={14} /> Log work</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setDialog("pay")}><Wallet size={14} /> Pay</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setDialog("advance")}><HandCoins size={14} /> Advance</button>
          </>}
          {contact.contact_type === "BUYER" && <>
            <Link className="btn btn-primary btn-sm" href={`/dashboard/sales?buyer=${contact.id}`}><ShoppingCart size={14} /> Invoices</Link>
            <button className="btn btn-ghost btn-sm" disabled={contact.ledger.balance <= 0} onClick={() => setDialog("buyerPay")}><Banknote size={14} /> Receive payment</button>
          </>}
          {(contact.contact_type === "SUPPLIER" || contact.contact_type === "EXT_SELLER") && <>
            <button className="btn btn-primary btn-sm" onClick={() => setDialog("purchase")}><Plus size={14} /> Purchase</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setDialog("supplierPay")}><Wallet size={14} /> Pay</button>
          </>}
          {contact.contact_type === "SALESMAN" && <>
            <button className="btn btn-primary btn-sm" onClick={() => setDialog("salary")}><Plus size={14} /> Post salary</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setDialog("expense")}><Plus size={14} /> Expense</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setDialog("salesmanPay")}><Wallet size={14} /> Pay</button>
          </>}
          <button className="btn btn-ghost btn-sm" onClick={() => setDialog("edit")} aria-label="Edit"><Pencil size={14} /></button>
          <button className="btn btn-ghost btn-sm" onClick={() => setDialog("archive")} aria-label="Archive"><Archive size={14} /></button>
        </>} />

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={chargeLabel} value={formatMoney(contact.ledger.charged, cur)} tone="blue" />
        <StatCard label={contact.contact_type === "BUYER" ? "Total received" : "Total paid"} value={formatMoney(contact.ledger.paid, cur)} tone="emerald" />
        <StatCard label="Balance" value={formatMoney(Math.abs(contact.ledger.balance), cur)} hint={balanceLabel(contact)}
          tone={contact.ledger.balance === 0 ? "emerald" : contact.ledger.balance > 0 ? "rose" : "amber"} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card title="Account statement" className="xl:col-span-2" padded={false}
          actions={<>
            <button className="btn btn-ghost btn-sm" onClick={() => downloadFile(`/reports/pdf/statement/${id}/`, "statement.pdf", rangeParams).catch((e) => toast.error("Download failed", errorMessage(e)))}><FileDown size={14} /> PDF</button>
            <button className="btn btn-ghost btn-sm" onClick={() => downloadFile(`/reports/export/statement/${id}/`, "statement.xlsx", { ...rangeParams, format: "xlsx" }).catch((e) => toast.error("Download failed", errorMessage(e)))}><FileDown size={14} /> Excel</button>
          </>}>
          <div className="flex flex-wrap gap-3 px-5 pb-3">
            <TextInput label="From" type="date" value={range.date_from} onChange={(v) => setRange({ ...range, date_from: v })} />
            <TextInput label="To" type="date" value={range.date_to} onChange={(v) => setRange({ ...range, date_to: v })} />
          </div>
          {loadingStatement && !statement ? <Spinner /> : !statement?.entries.length ? (
            <EmptyState title="No transactions in this period" />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Date</th><th>Description</th><th>Ref.</th><th className="text-right">Charge</th><th className="text-right">Payment</th><th className="text-right">Balance</th></tr></thead>
                <tbody>
                  <tr><td colSpan={5} className="text-muted">Opening balance</td><td className="text-right font-mono">{formatMoney(statement.opening_balance, cur)}</td></tr>
                  {statement.entries.map((e, i) => (
                    <tr key={`${e.reference}-${i}`}>
                      <td>{formatDate(e.date)}</td>
                      <td className="wrap">
                        {e.link ? <Link className="link" href={`/dashboard/sales/invoice/${e.link}`}>{e.description}</Link> : e.description}
                        {e.type === "ADVANCE" && <> <Badge tone="amber">advance</Badge></>}
                      </td>
                      <td className="font-mono text-xs">{e.reference}</td>
                      <td className="text-right font-mono">{e.charge ? formatMoney(e.charge, cur) : ""}</td>
                      <td className="text-right font-mono text-pos">{e.payment ? formatMoney(e.payment, cur) : ""}</td>
                      <td className="text-right font-mono font-semibold">{formatMoney(e.balance, cur)}</td>
                    </tr>
                  ))}
                  <tr><td colSpan={3} className="font-semibold">Closing balance</td>
                    <td className="text-right font-mono">{formatMoney(statement.total_charges, cur)}</td>
                    <td className="text-right font-mono">{formatMoney(statement.total_payments, cur)}</td>
                    <td className="text-right font-mono font-bold">{formatMoney(statement.closing_balance, cur)}</td></tr>
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card title="Details">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              {([
                ["Phone", contact.phone_primary], ["Email", contact.email], ["Address", contact.address], ["Country", contact.country],
                ...(contact.contact_type === "BUYER" ? [["Credit limit", contact.buyer_credit_limit ? formatMoney(contact.buyer_credit_limit, "SAR") : "No limit"]] : []),
                ...(contact.contact_type === "WORKER" ? [["Operation", contact.worker_role], ["Joined", formatDate(contact.worker_join_date)],
                  ["Left", contact.worker_leave_date ? formatDate(contact.worker_leave_date) : ""], ["Status", contact.worker_is_active ? "Working" : "Not working"]] : []),
                ...(contact.contact_type === "SALESMAN" ? [["Territory", contact.salesman_territory],
                  ["Salary", contact.salary_sar ? `${formatMoney(contact.salary_sar, "SAR")} on day ${contact.salary_day ?? 1}` : ""]] : []),
                ...(contact.contact_type === "SUPPLIER" || contact.contact_type === "EXT_SELLER" ? [["Supplies", contact.supplier_material_type],
                  ["Terms", contact.supplier_payment_terms]] : []),
                ["Notes", contact.notes],
              ] as [string, string][]).filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd style={{ color: "var(--text-primary)" }}>{v}</dd></div>
              ))}
            </dl>
          </Card>
          {contact.contact_type === "BUYER" && (
            <Card title="Latest invoices" padded={false}>
              {!invoices?.results.length ? <EmptyState title="No invoices yet" /> : (
                <ul>{invoices.results.map((o) => (
                  <li key={o.id} style={{ borderTop: "1px solid var(--border-subtle)" }}>
                    <Link href={`/dashboard/sales/invoice/${o.id}`} className="flex justify-between px-5 py-3 text-sm hover:bg-[var(--bg-hover)]">
                      <span>{o.order_number}<span className="block text-xs text-muted">{formatDate(o.order_date)} · {o.status.toLowerCase()}</span></span>
                      <span className="text-right font-mono">{formatMoney(o.total_amount, o.currency)}
                        <span className={`block text-xs ${o.balance_due > 0 ? "text-neg" : "text-pos"}`}>{o.balance_due > 0 ? `${formatMoney(o.balance_due, o.currency)} due` : "paid"}</span></span>
                    </Link>
                  </li>))}</ul>
              )}
            </Card>
          )}
        </div>
      </div>

      <ContactFormModal open={dialog === "edit"} onClose={close} contact={contact} onSaved={() => reload()} />
      <ProductionLogModal open={dialog === "log"} onClose={close} workerId={contact.id} />
      <WorkerPaymentModal open={dialog === "pay" || dialog === "advance"} onClose={close} workerId={contact.id} advance={dialog === "advance"} />
      <SupplierPurchaseModal open={dialog === "purchase"} onClose={close} supplierId={contact.id} />
      <SupplierPaymentModal open={dialog === "supplierPay"} onClose={close} supplierId={contact.id} />
      <SalesmanEntryModal open={dialog === "salary"} onClose={close} salesman={contact} kind="SALARY" />
      <SalesmanEntryModal open={dialog === "expense"} onClose={close} salesman={contact} kind="EXPENSE" />
      <SalesmanEntryModal open={dialog === "salesmanPay"} onClose={close} salesman={contact} kind="PAYMENT" />
      <BuyerPaymentModal open={dialog === "buyerPay"} onClose={close} buyer={contact} />
      <ConfirmDialog open={dialog === "archive"} title={`Archive ${contact.full_name}`} confirmLabel="Archive"
        message="Archived contacts are hidden from lists and forms. A contact with an open balance cannot be archived."
        onCancel={close}
        onConfirm={async () => {
          try {
            await RecordsAPI.archiveContact(contact.id);
            toast.success("Contact archived");
            void refreshKeys("/records/");
            router.replace(back.href);
          } catch (e) { toast.error("Could not archive", errorMessage(e)); close(); }
        }} />
    </>
  );
}
