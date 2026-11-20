"use client";

/**
 * Data-entry dialogs shared by several pages (production, finance, directory, sales).
 * Each dialog validates input, calls the API and reports success/failure with a toast.
 */
import { useMemo, useState, type ReactElement } from "react";
import { mutate } from "swr";

import { errorMessage } from "@/lib/api";
import type { Contact, ContactInput, ContactType } from "@/lib/api-contracts";
import { formatMoney, monthISO, todayISO } from "@/lib/currency";
import { FinanceAPI } from "@/lib/finance-api";
import { useMaterials, useOperations } from "@/lib/hooks";
import { ProductionAPI } from "@/lib/production-api";
import { RecordsAPI } from "@/lib/records-api";

import { ContactSelect, PAYMENT_METHODS, VariantSelect } from "./pickers";
import { useToast } from "./toast";
import { Checkbox, Modal, SelectInput, TextArea, TextInput } from "./ui";

/** Render a dialog only while it is open, so each opening starts from fresh props. */
function mountWhenOpen<P extends { open: boolean }>(Component: (props: P) => ReactElement) {
  function Mounted(props: P) {
    return props.open ? <Component {...props} /> : null;
  }
  return Mounted;
}

/** Revalidate every cached API key whose path starts with one of the prefixes. */
export const refreshKeys = (...prefixes: string[]) =>
  mutate((key) => typeof key === "string" && prefixes.some((p) => key.startsWith(p)));

const refreshLedgers = () => refreshKeys("/records/", "/finance/", "/production/", "/reports/", "/core/", "/inventory/", "/orders/");

function useSubmit(onDone: () => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>, success: string, failure: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      void refreshLedgers();
      onDone();
    } catch (e) {
      toast.error(failure, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

const Footer = ({ onClose, onSubmit, disabled, label = "Save" }: { onClose: () => void; onSubmit: () => void; disabled: boolean; label?: string }) => (
  <>
    <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
    <button className="btn btn-primary btn-sm" disabled={disabled} onClick={onSubmit}>{label}</button>
  </>
);

/* ── Production log ───────────────────────────────────── */
function ProductionLogModalBody({ open, onClose, workerId }: { open: boolean; onClose: () => void; workerId?: string }) {
  const { data: operations } = useOperations();
  const [form, setForm] = useState({ worker: workerId ?? "", variant: "", operation: "", quantity: "", rate: "", date: todayISO(), notes: "" });
  const operation = operations?.find((o) => o.id === form.operation);
  const rate = form.rate === "" ? operation?.default_rate_per_dozen ?? 0 : Number(form.rate);
  const qty = Number(form.quantity) || 0;
  const { busy, run } = useSubmit(() => { setForm((f) => ({ ...f, quantity: "", notes: "" })); onClose(); });
  const finalNeedsWhole = operation?.is_final_step && qty > 0 && !Number.isInteger(qty);

  return (
    <Modal open={open} onClose={onClose} title="Log production" size="lg" footer={
      <Footer onClose={onClose} disabled={busy || !form.worker || !form.variant || !form.operation || qty <= 0 || !!finalNeedsWhole}
        onSubmit={() => run(() => ProductionAPI.createLog({
          worker: form.worker, product_variant: form.variant, operation: form.operation, quantity_dozens: qty,
          rate_per_dozen: form.rate === "" ? undefined : Number(form.rate), date: form.date, notes: form.notes,
        }), "Production logged", "Could not log production")} />
    }>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {!workerId && <ContactSelect type="WORKER" label="Worker" value={form.worker} required
          filter={(c) => c.worker_is_active} onChange={(id) => setForm({ ...form, worker: id })} />}
        <SelectInput label="Operation" value={form.operation} required placeholder="Select…"
          options={(operations ?? []).map((o) => ({ value: o.id, label: o.name }))}
          onChange={(id) => setForm({ ...form, operation: id, rate: "" })} />
        <div className="sm:col-span-2">
          <VariantSelect value={form.variant} onChange={(id) => setForm({ ...form, variant: id })} required showStock={false} />
        </div>
        <TextInput label="Quantity (dozens)" type="number" min={0.01} step="0.01" value={form.quantity}
          onChange={(v) => setForm({ ...form, quantity: v })} required />
        <TextInput label="Rate (PKR per dozen)" type="number" min={0} step="0.01" value={form.rate}
          placeholder={operation ? String(operation.default_rate_per_dozen) : ""}
          onChange={(v) => setForm({ ...form, rate: v })} hint="Empty uses the operation's default rate." />
        <TextInput label="Date" type="date" value={form.date} max={todayISO()} onChange={(v) => setForm({ ...form, date: v })} />
        <div className="self-end rounded-md p-3 text-sm" style={{ background: "var(--bg-glass)" }}>
          Worker earns <b className="font-mono">{formatMoney(qty * rate, "PKR")}</b>
        </div>
      </div>
      {operation && (
        <p className="callout callout-info mt-4">
          {operation.is_upper_creator && `Adds ${qty || 0} dz to this product's upper pool.`}
          {operation.is_upper_consumer && `Uses ${qty || 0} dz from this product's upper pool.`}
          {operation.is_final_step && `Adds ${qty || 0} finished dozens to Pakistan Ready stock.`}
          {!operation.is_upper_creator && !operation.is_upper_consumer && !operation.is_final_step && "Only the worker's earnings change."}
        </p>
      )}
      {finalNeedsWhole && <p className="field-error mt-2">Finished goods enter stock in whole dozens.</p>}
      <div className="mt-4"><TextArea label="Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={2} /></div>
    </Modal>
  );
}

/* ── Worker payment ───────────────────────────────────── */
function WorkerPaymentModalBody({ open, onClose, workerId, advance = false }: { open: boolean; onClose: () => void; workerId?: string; advance?: boolean }) {
  const [form, setForm] = useState({ worker: workerId ?? "", amount: "", date: todayISO(), is_advance: advance, notes: "" });
  const { busy, run } = useSubmit(() => { setForm((f) => ({ ...f, amount: "", notes: "" })); onClose(); });
  return (
    <Modal open={open} onClose={onClose} title={form.is_advance ? "Give advance" : "Pay worker"} size="sm" footer={
      <Footer onClose={onClose} disabled={busy || !form.worker || !(Number(form.amount) > 0)}
        onSubmit={() => run(() => ProductionAPI.createPayment({ worker: form.worker, amount: Number(form.amount), date: form.date,
          is_advance: form.is_advance, notes: form.notes }), "Payment recorded", "Could not record payment")} />
    }>
      <div className="space-y-4">
        {!workerId && <ContactSelect type="WORKER" label="Worker" value={form.worker} required onChange={(id) => setForm({ ...form, worker: id })} />}
        <TextInput label="Amount (PKR)" type="number" min={0.01} step="0.01" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} required autoFocus />
        <TextInput label="Date" type="date" value={form.date} max={todayISO()} onChange={(v) => setForm({ ...form, date: v })} />
        <Checkbox label="This is an advance" hint="Paid before the work is done; the balance goes negative until earned."
          checked={form.is_advance} onChange={(v) => setForm({ ...form, is_advance: v })} />
        <TextArea label="Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={2} />
      </div>
    </Modal>
  );
}

/* ── Supplier purchase & payment ──────────────────────── */
function SupplierPurchaseModalBody({ open, onClose, supplierId }: { open: boolean; onClose: () => void; supplierId?: string }) {
  const { data: materials } = useMaterials();
  const [form, setForm] = useState({ supplier: supplierId ?? "", date: todayISO(), description: "", material: "", quantity: "", amount: "", reference: "", notes: "" });
  const { busy, run } = useSubmit(() => { setForm((f) => ({ ...f, description: "", quantity: "", amount: "", reference: "", notes: "" })); onClose(); });
  return (
    <Modal open={open} onClose={onClose} title="Record purchase" footer={
      <Footer onClose={onClose} disabled={busy || !form.supplier || !form.description.trim() || !(Number(form.amount) > 0) || (!!form.material && !(Number(form.quantity) > 0))}
        onSubmit={() => run(() => FinanceAPI.createPurchase({ supplier: form.supplier, purchase_date: form.date, description: form.description,
          raw_material: form.material || null, quantity: form.material ? Number(form.quantity) : null, amount: Number(form.amount),
          invoice_reference: form.reference, notes: form.notes }), "Purchase recorded", "Could not record purchase")} />
    }>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {!supplierId && <ContactSelect type={["SUPPLIER", "EXT_SELLER"]} label="Supplier" value={form.supplier} required onChange={(id) => setForm({ ...form, supplier: id })} />}
        <TextInput label="Date" type="date" value={form.date} max={todayISO()} onChange={(v) => setForm({ ...form, date: v })} />
        <TextInput label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} required className="sm:col-span-2" />
        <SelectInput label="Raw material (optional)" value={form.material} placeholder="Not linked"
          options={(materials?.results ?? []).map((m) => ({ value: m.id, label: `${m.name} (${m.unit})` }))}
          onChange={(v) => setForm({ ...form, material: v })} hint="Linking adds the quantity to material stock." />
        <TextInput label="Quantity" type="number" min={0} step="0.01" value={form.quantity} disabled={!form.material} onChange={(v) => setForm({ ...form, quantity: v })} />
        <TextInput label="Total amount (PKR)" type="number" min={0.01} step="0.01" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} required />
        <TextInput label="Supplier invoice #" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} />
      </div>
      <div className="mt-4"><TextArea label="Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={2} /></div>
    </Modal>
  );
}

function SupplierPaymentModalBody({ open, onClose, supplierId }: { open: boolean; onClose: () => void; supplierId?: string }) {
  const [form, setForm] = useState({ supplier: supplierId ?? "", date: todayISO(), amount: "", method: "CASH", reference: "", notes: "" });
  const { busy, run } = useSubmit(() => { setForm((f) => ({ ...f, amount: "", reference: "", notes: "" })); onClose(); });
  return (
    <Modal open={open} onClose={onClose} title="Pay supplier" size="sm" footer={
      <Footer onClose={onClose} disabled={busy || !form.supplier || !(Number(form.amount) > 0)}
        onSubmit={() => run(() => FinanceAPI.createSupplierPayment({ supplier: form.supplier, payment_date: form.date, amount: Number(form.amount),
          payment_method: form.method as never, reference_number: form.reference, notes: form.notes }), "Payment recorded", "Could not record payment")} />
    }>
      <div className="space-y-4">
        {!supplierId && <ContactSelect type={["SUPPLIER", "EXT_SELLER"]} label="Supplier" value={form.supplier} required onChange={(id) => setForm({ ...form, supplier: id })} />}
        <TextInput label="Amount (PKR)" type="number" min={0.01} step="0.01" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} required autoFocus />
        <SelectInput label="Method" value={form.method} onChange={(v) => setForm({ ...form, method: v })} options={PAYMENT_METHODS} />
        <TextInput label="Date" type="date" value={form.date} max={todayISO()} onChange={(v) => setForm({ ...form, date: v })} />
        <TextInput label="Reference" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} />
      </div>
    </Modal>
  );
}

/* ── Salesman ledger ──────────────────────────────────── */
function SalesmanEntryModalBody({ open, onClose, salesman, kind }: {
  open: boolean; onClose: () => void; salesman?: Contact; kind: "SALARY" | "EXPENSE" | "PAYMENT";
}) {
  const [form, setForm] = useState({ salesman: salesman?.id ?? "", date: todayISO(),
    amount: kind === "SALARY" && salesman?.salary_sar ? String(salesman.salary_sar) : "", month: monthISO(), category: "RENT", description: "" });
  const { busy, run } = useSubmit(() => { setForm((f) => ({ ...f, amount: "", description: "" })); onClose(); });
  const titles = { SALARY: "Post monthly salary", EXPENSE: "Add salesman expense", PAYMENT: "Pay salesman" };
  return (
    <Modal open={open} onClose={onClose} title={titles[kind]} size="sm" footer={
      <Footer onClose={onClose} disabled={busy || !form.salesman || !(Number(form.amount) > 0) || (kind === "EXPENSE" && !form.description.trim())}
        onSubmit={() => run(() => FinanceAPI.createSalesmanEntry({ salesman: form.salesman, entry_type: kind, entry_date: form.date,
          amount: Number(form.amount), salary_month: kind === "SALARY" ? form.month : "", expense_category: kind === "EXPENSE" ? form.category : "",
          description: form.description }), "Entry recorded", "Could not record entry")} />
    }>
      <div className="space-y-4">
        {!salesman && <ContactSelect type="SALESMAN" label="Salesman" value={form.salesman} required onChange={(id) => setForm({ ...form, salesman: id })} />}
        {kind === "SALARY" && <TextInput label="Salary month" type="month" value={form.month} onChange={(v) => setForm({ ...form, month: v })} required />}
        {kind === "EXPENSE" && <SelectInput label="Category" value={form.category} onChange={(v) => setForm({ ...form, category: v })}
          options={[{ value: "RENT", label: "Rent" }, { value: "FOOD", label: "Food" }, { value: "FUEL", label: "Fuel / transport" },
            { value: "PHONE", label: "Phone" }, { value: "OTHER", label: "Other" }]} />}
        <TextInput label="Amount (SAR)" type="number" min={0.01} step="0.01" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} required />
        <TextInput label="Date" type="date" value={form.date} max={todayISO()} onChange={(v) => setForm({ ...form, date: v })} />
        <TextInput label={kind === "EXPENSE" ? "Description *" : "Description"} value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
      </div>
    </Modal>
  );
}

/* ── Buyer payment (applied to oldest invoices first) ── */
function BuyerPaymentModalBody({ open, onClose, buyer }: { open: boolean; onClose: () => void; buyer?: Contact }) {
  const [form, setForm] = useState({ buyer: buyer?.id ?? "", amount: "", date: todayISO(), method: "CASH", reference: "", notes: "" });
  const [selected, setSelected] = useState<Contact | undefined>(buyer);
  const { busy, run } = useSubmit(() => { setForm((f) => ({ ...f, amount: "", reference: "", notes: "" })); onClose(); });
  const due = selected?.ledger.balance ?? 0;
  return (
    <Modal open={open} onClose={onClose} title="Receive buyer payment" size="sm" footer={
      <Footer onClose={onClose} disabled={busy || !form.buyer || !(Number(form.amount) > 0) || Number(form.amount) > due}
        onSubmit={() => run(() => RecordsAPI.receiveBuyerPayment(form.buyer, { amount: Number(form.amount), payment_date: form.date,
          payment_method: form.method as never, reference_number: form.reference, notes: form.notes }), "Payment received", "Could not record payment")} />
    }>
      <div className="space-y-4">
        {!buyer && <ContactSelect type="BUYER" label="Buyer" value={form.buyer} required filter={(c) => c.ledger.balance > 0}
          onChange={(id, c) => { setForm({ ...form, buyer: id }); setSelected(c); }} />}
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Outstanding: <b className="font-mono">{formatMoney(due, "SAR")}</b></p>
        <TextInput label="Amount (SAR)" type="number" min={0.01} max={due} step="0.01" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} required
          hint="Applied to the oldest unpaid invoices first." />
        <SelectInput label="Method" value={form.method} onChange={(v) => setForm({ ...form, method: v })} options={PAYMENT_METHODS} />
        <TextInput label="Date" type="date" value={form.date} max={todayISO()} onChange={(v) => setForm({ ...form, date: v })} />
        <TextInput label="Reference" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} />
      </div>
    </Modal>
  );
}

/* ── Contact create / edit ────────────────────────────── */
export const CONTACT_TYPES: { value: ContactType; label: string; color: string }[] = [
  { value: "BUYER", label: "Buyer", color: "#3B82F6" },
  { value: "WORKER", label: "Worker", color: "#10B981" },
  { value: "SALESMAN", label: "Salesman", color: "#F59E0B" },
  { value: "SUPPLIER", label: "Supplier", color: "#8B5CF6" },
  { value: "EXT_SELLER", label: "External seller", color: "#F97316" },
];

function ContactFormModalBody({ open, onClose, contact, defaultType = "BUYER", onSaved }: {
  open: boolean; onClose: () => void; contact?: Contact; defaultType?: ContactType; onSaved?: (c: Contact) => void;
}) {
  const toast = useToast();
  const { data: operations } = useOperations();
  const initial = useMemo<ContactInput>(() => contact ? { ...contact } : {
    contact_type: defaultType, full_name: "", phone_primary: "", email: "", company_name: "", address: "", city: "",
    country: defaultType === "BUYER" || defaultType === "SALESMAN" ? "Saudi Arabia" : "Pakistan", notes: "",
    worker_is_active: true, buyer_credit_limit: 0, worker_join_date: todayISO(),
  }, [contact, defaultType]);
  const [form, setForm] = useState<ContactInput>(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ContactInput>(k: K) => (v: ContactInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const type = form.contact_type as ContactType;

  const save = async () => {
    setBusy(true);
    try {
      const payload: ContactInput = { ...form };
      for (const key of ["worker_join_date", "worker_leave_date"] as const) if (!payload[key]) payload[key] = null;
      if (payload.salary_sar === undefined || (payload.salary_sar as unknown) === "") payload.salary_sar = null;
      const saved = contact ? await RecordsAPI.updateContact(contact.id, payload) : await RecordsAPI.createContact(payload);
      toast.success(contact ? "Contact updated" : "Contact created", saved.full_name);
      void refreshKeys("/records/", "/reports/");
      onSaved?.(saved);
      onClose();
    } catch (e) { toast.error("Could not save contact", errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={contact ? `Edit ${contact.full_name}` : "New contact"} size="lg"
      footer={<Footer onClose={onClose} disabled={busy || !form.full_name?.trim()} onSubmit={save} />}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectInput label="Type" value={type} disabled={!!contact} onChange={(v) => set("contact_type")(v as ContactType)}
          options={CONTACT_TYPES.map((t) => ({ value: t.value, label: t.label }))} />
        <TextInput label="Full name" value={form.full_name ?? ""} onChange={set("full_name")} required autoFocus />
        <TextInput label="Phone" value={form.phone_primary ?? ""} onChange={set("phone_primary")} />
        <TextInput label="Email" type="email" value={form.email ?? ""} onChange={set("email")} />
        <TextInput label="Company" value={form.company_name ?? ""} onChange={set("company_name")} />
        <TextInput label="City" value={form.city ?? ""} onChange={set("city")} />
        <TextInput label="Country" value={form.country ?? ""} onChange={set("country")} />
        <TextInput label="Address" value={form.address ?? ""} onChange={set("address")} />

        {type === "BUYER" && <TextInput label="Credit limit (SAR, 0 = none)" type="number" min={0} step="0.01"
          value={form.buyer_credit_limit ?? 0} onChange={(v) => set("buyer_credit_limit")(Number(v))} />}

        {type === "WORKER" && <>
          <SelectInput label="Main operation" value={form.worker_role ?? ""} onChange={set("worker_role")} placeholder="—"
            options={(operations ?? []).map((o) => ({ value: o.name, label: o.name }))} />
          <TextInput label="Join date" type="date" value={form.worker_join_date ?? ""} onChange={set("worker_join_date")} />
          <TextInput label="Leave date" type="date" value={form.worker_leave_date ?? ""} onChange={set("worker_leave_date")} />
          <div className="self-end"><Checkbox label="Currently working" checked={!!form.worker_is_active} onChange={set("worker_is_active")} /></div>
        </>}

        {type === "SALESMAN" && <>
          <TextInput label="Territory" value={form.salesman_territory ?? ""} onChange={set("salesman_territory")} />
          <TextInput label="Monthly salary (SAR)" type="number" min={0} step="0.01" value={form.salary_sar ?? ""}
            onChange={(v) => set("salary_sar")(v === "" ? null : Number(v))} />
          <TextInput label="Salary day (1-28)" type="number" min={1} max={28} value={form.salary_day ?? ""}
            onChange={(v) => set("salary_day")(v === "" ? null : Number(v))} />
        </>}

        {(type === "SUPPLIER" || type === "EXT_SELLER") && <>
          <TextInput label="Materials supplied" value={form.supplier_material_type ?? ""} onChange={set("supplier_material_type")} />
          <TextInput label="Payment terms" value={form.supplier_payment_terms ?? ""} onChange={set("supplier_payment_terms")} placeholder="e.g. Net 30" />
        </>}
      </div>
      <div className="mt-4"><TextArea label="Notes" value={form.notes ?? ""} onChange={set("notes")} rows={2} /></div>
    </Modal>
  );
}

export const ProductionLogModal = mountWhenOpen(ProductionLogModalBody);

export const WorkerPaymentModal = mountWhenOpen(WorkerPaymentModalBody);

export const SupplierPurchaseModal = mountWhenOpen(SupplierPurchaseModalBody);

export const SupplierPaymentModal = mountWhenOpen(SupplierPaymentModalBody);

export const SalesmanEntryModal = mountWhenOpen(SalesmanEntryModalBody);

export const BuyerPaymentModal = mountWhenOpen(BuyerPaymentModalBody);

export const ContactFormModal = mountWhenOpen(ContactFormModalBody);
