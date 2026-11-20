"use client";

import { ClipboardList, Info, Plus, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ExportButton } from "@/components/export-button";
import { ContactFormModal, ProductionLogModal, WorkerPaymentModal, refreshKeys } from "@/components/forms";
import { useToast } from "@/components/toast";
import {
  Badge, Card, Checkbox, EmptyState, ErrorState, Modal, PageHeader, Pager, ReasonDialog, Segmented, Spinner, Tabs, TextInput,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { Operation, ProductionLog, WorkerPayment } from "@/lib/api-contracts";
import { AUTOMATION_RULES } from "@/lib/automation-rules";
import { formatDate, formatDozens, formatMoney, formatNumber, todayISO } from "@/lib/currency";
import { useContacts, useOperations, useProductionLogs, useUpperPools, useWorkerPayments } from "@/lib/hooks";
import { ProductionAPI } from "@/lib/production-api";

type Tab = "logs" | "workers" | "payments" | "operations" | "pool";

function rangeFor(preset: string) {
  const today = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (preset === "week") { const d = new Date(today); d.setDate(d.getDate() - 6); return { date_from: iso(d) }; }
  if (preset === "month") return { date_from: iso(new Date(today.getFullYear(), today.getMonth(), 1)) };
  if (preset === "year") return { date_from: iso(new Date(today.getFullYear(), 0, 1)) };
  return {};
}

export default function ProductionPage() {
  const [tab, setTab] = useState<Tab>("logs");
  const [logOpen, setLogOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  return (
    <>
      <PageHeader title="Production & payroll" subtitle="Piece-rate work in dozens, worker balances and the upper pool."
        actions={<>
          <ExportButton kind="production" />
          <button className="btn btn-ghost btn-sm" onClick={() => setPayOpen(true)}><Wallet size={14} /> Pay worker</button>
          <button className="btn btn-primary btn-sm" onClick={() => setLogOpen(true)}><ClipboardList size={14} /> Log production</button>
        </>} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: "logs", label: "Production log" }, { value: "workers", label: "Workers" },
        { value: "payments", label: "Payments" }, { value: "operations", label: "Operations & rates" },
        { value: "pool", label: "Upper pool & rules" },
      ]} />
      {tab === "logs" && <LogsTab />}
      {tab === "workers" && <WorkersTab />}
      {tab === "payments" && <PaymentsTab />}
      {tab === "operations" && <OperationsTab />}
      {tab === "pool" && <PoolTab />}
      <ProductionLogModal open={logOpen} onClose={() => setLogOpen(false)} />
      <WorkerPaymentModal open={payOpen} onClose={() => setPayOpen(false)} />
    </>
  );
}

function LogsTab() {
  const toast = useToast();
  const [preset, setPreset] = useState("month");
  const [operation, setOperation] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [voiding, setVoiding] = useState<ProductionLog | null>(null);
  const { data: operations } = useOperations();
  const { data, error, isLoading, mutate } = useProductionLogs({ ...rangeFor(preset), operation, search, page });
  const totalDz = data?.results.reduce((t, l) => t + l.quantity_dozens, 0) ?? 0;
  const totalEarned = data?.results.reduce((t, l) => t + l.total_earned, 0) ?? 0;

  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center gap-3 p-5">
        <Segmented value={preset} onChange={(v) => { setPreset(v); setPage(1); }} options={[
          { value: "week", label: "7 days" }, { value: "month", label: "This month" }, { value: "year", label: "This year" }, { value: "all", label: "All" }]} />
        <select className="input-field input-sm w-48" value={operation} onChange={(e) => { setOperation(e.target.value); setPage(1); }} aria-label="Operation">
          <option value="">All operations</option>
          {operations?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <input className="input-field input-sm min-w-[200px] flex-1" placeholder="Search worker, product, SKU…" value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      </div>
      {error ? <div className="p-5"><ErrorState error={error} onRetry={() => mutate()} /></div>
        : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No production in this period" />
        : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Worker</th><th>Operation</th><th>Product</th><th className="text-right">Dozens</th>
                <th className="text-right">Rate</th><th className="text-right">Earned (PKR)</th><th /></tr></thead>
              <tbody>
                {data.results.map((l) => (
                  <tr key={l.id}>
                    <td>{formatDate(l.date)}</td>
                    <td><Link className="link" href={`/dashboard/production/worker/${l.worker}`}>{l.worker_name}</Link></td>
                    <td>{l.operation_name}</td>
                    <td><Link className="link" href={`/dashboard/inventory/product/${l.product_id}`}>{l.product_name}</Link>
                      <span className="block text-xs text-muted">{l.size} / {l.color}{l.shoe_model ? ` / ${l.shoe_model}` : ""}</span></td>
                    <td className="text-right font-mono">{formatNumber(l.quantity_dozens)}</td>
                    <td className="text-right font-mono">{formatNumber(l.rate_per_dozen)}</td>
                    <td className="text-right font-mono">{formatNumber(l.total_earned)}</td>
                    <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setVoiding(l)}>Void</button></td>
                  </tr>
                ))}
                <tr><td colSpan={4} className="font-semibold">Page total</td><td className="text-right font-mono font-semibold">{formatNumber(totalDz)}</td>
                  <td /><td className="text-right font-mono font-semibold">{formatNumber(totalEarned)}</td><td /></tr>
              </tbody>
            </table>
          </div>
        )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
      <ReasonDialog open={!!voiding} title="Void production entry" confirmLabel="Void entry"
        message="Voiding reverses the worker's earnings, the upper pool and (for finishing) the Pakistan stock. The entry stays in the audit log."
        onCancel={() => setVoiding(null)}
        onConfirm={async (reason) => {
          if (!voiding) return;
          try {
            await ProductionAPI.voidLog(voiding.id, reason);
            toast.success("Entry voided");
            setVoiding(null);
            void refreshKeys("/production/", "/records/", "/inventory/", "/core/");
          } catch (e) { toast.error("Could not void", errorMessage(e)); }
        }} />
    </Card>
  );
}

function WorkersTab() {
  const [status, setStatus] = useState<"active" | "all">("active");
  const [creating, setCreating] = useState(false);
  const { data, error, isLoading } = useContacts("WORKER", { worker_is_active: status === "active" ? true : undefined });
  return (
    <Card padded={false}>
      <div className="flex items-center justify-between gap-3 p-5">
        <Segmented value={status} onChange={setStatus} options={[{ value: "active", label: "Working" }, { value: "all", label: "All" }]} />
        <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> New worker</button>
      </div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No workers" /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Worker</th><th>Operation</th><th>Status</th><th className="text-right">Earned</th>
                <th className="text-right">Paid</th><th className="text-right">Balance (PKR)</th></tr></thead>
              <tbody>
                {data.results.map((w) => (
                  <tr key={w.id}>
                    <td><Link className="link" href={`/dashboard/production/worker/${w.id}`}>{w.full_name}</Link></td>
                    <td>{w.worker_role || "—"}</td>
                    <td>{w.worker_is_active ? <Badge tone="emerald">Working</Badge> : <Badge tone="gray">Left</Badge>}</td>
                    <td className="text-right font-mono">{formatNumber(w.ledger.charged)}</td>
                    <td className="text-right font-mono">{formatNumber(w.ledger.paid)}</td>
                    <td className={`text-right font-mono font-semibold ${w.ledger.balance > 0 ? "text-neg" : w.ledger.balance < 0 ? "text-pos" : ""}`}>
                      {formatNumber(w.ledger.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <ContactFormModal open={creating} onClose={() => setCreating(false)} defaultType="WORKER" />
    </Card>
  );
}

function PaymentsTab() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [voiding, setVoiding] = useState<WorkerPayment | null>(null);
  const { data, error, isLoading } = useWorkerPayments({ page });
  return (
    <Card padded={false}>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No worker payments yet" /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Worker</th><th>Type</th><th className="text-right">Amount (PKR)</th><th>Notes</th><th>By</th><th /></tr></thead>
              <tbody>
                {data.results.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.date)}</td>
                    <td><Link className="link" href={`/dashboard/production/worker/${p.worker}`}>{p.worker_name}</Link></td>
                    <td>{p.is_advance ? <Badge tone="amber">Advance</Badge> : <Badge tone="emerald">Payment</Badge>}</td>
                    <td className="text-right font-mono">{formatNumber(p.amount)}</td>
                    <td className="max-w-[220px] truncate">{p.notes}</td>
                    <td>{p.recorded_by_name ?? "—"}</td>
                    <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setVoiding(p)}>Void</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
      <ReasonDialog open={!!voiding} title="Void payment" confirmLabel="Void payment"
        message={`Voiding ${voiding ? formatMoney(voiding.amount, "PKR") : ""} adds it back to what is owed to ${voiding?.worker_name ?? "the worker"}.`}
        onCancel={() => setVoiding(null)}
        onConfirm={async (reason) => {
          if (!voiding) return;
          try {
            await ProductionAPI.voidPayment(voiding.id, reason);
            toast.success("Payment voided");
            setVoiding(null);
            void refreshKeys("/production/", "/records/", "/finance/", "/reports/");
          } catch (e) { toast.error("Could not void", errorMessage(e)); }
        }} />
    </Card>
  );
}

function OperationsTab() {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useOperations();
  const [editing, setEditing] = useState<Partial<Operation> | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      const payload = { name: editing.name, description: editing.description ?? "", sequence: Number(editing.sequence ?? 0),
        default_rate_per_dozen: Number(editing.default_rate_per_dozen ?? 0), is_upper_creator: !!editing.is_upper_creator,
        is_upper_consumer: !!editing.is_upper_consumer, is_final_step: !!editing.is_final_step };
      if (editing.id) await ProductionAPI.updateOperation(editing.id, payload);
      else await ProductionAPI.createOperation(payload);
      toast.success("Operation saved");
      setEditing(null);
      void mutate();
    } catch (e) { toast.error("Could not save", errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Card padded={false}>
      <div className="flex justify-between gap-3 p-5">
        <p className="text-sm text-muted">Default rates pre-fill the production form; each entry can still use its own agreed rate.</p>
        <button className="btn btn-primary btn-sm" onClick={() => setEditing({ sequence: (data?.length ?? 0) + 1, default_rate_per_dozen: 0 })}><Plus size={14} /> New operation</button>
      </div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner /> : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>#</th><th>Operation</th><th>Effect</th><th className="text-right">Default rate (PKR/dz)</th><th /></tr></thead>
            <tbody>
              {data?.map((o) => (
                <tr key={o.id}>
                  <td>{o.sequence}</td><td className="font-medium">{o.name}</td>
                  <td>{o.is_upper_creator ? <Badge tone="amber">adds uppers</Badge> : o.is_upper_consumer ? <Badge tone="violet">uses uppers</Badge>
                    : o.is_final_step ? <Badge tone="emerald">adds PK stock</Badge> : <span className="text-muted">wages only</span>}</td>
                  <td className="text-right font-mono">{formatNumber(o.default_rate_per_dozen)}</td>
                  <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setEditing(o)}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit operation" : "New operation"} size="sm" footer={<>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={busy || !editing?.name} onClick={save}>Save</button>
      </>}>
        {editing && (
          <div className="space-y-4">
            <TextInput label="Name" value={editing.name ?? ""} onChange={(v) => setEditing({ ...editing, name: v })} required />
            <div className="grid grid-cols-2 gap-4">
              <TextInput label="Step #" type="number" min={0} value={editing.sequence ?? 0} onChange={(v) => setEditing({ ...editing, sequence: Number(v) })} />
              <TextInput label="Default rate (PKR/dz)" type="number" min={0} step="0.01" value={editing.default_rate_per_dozen ?? 0}
                onChange={(v) => setEditing({ ...editing, default_rate_per_dozen: Number(v) })} />
            </div>
            <Checkbox label="Creates uppers (adds to upper pool)" checked={!!editing.is_upper_creator}
              onChange={(v) => setEditing({ ...editing, is_upper_creator: v, is_upper_consumer: v ? false : editing.is_upper_consumer })} />
            <Checkbox label="Uses uppers (takes from upper pool)" checked={!!editing.is_upper_consumer}
              onChange={(v) => setEditing({ ...editing, is_upper_consumer: v, is_upper_creator: v ? false : editing.is_upper_creator })} />
            <Checkbox label="Final step (adds finished dozens to Pakistan stock)" checked={!!editing.is_final_step}
              onChange={(v) => setEditing({ ...editing, is_final_step: v })} />
          </div>
        )}
      </Modal>
    </Card>
  );
}

function PoolTab() {
  const { data, isLoading } = useUpperPools();
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card title="Uppers available by product" padded={false}>
        {isLoading && !data ? <Spinner /> : !data?.length ? <EmptyState title="No uppers made yet" /> : (
          <table className="data-table">
            <thead><tr><th>Product</th><th className="text-right">Available</th><th>Updated</th></tr></thead>
            <tbody>{data.map((p) => (
              <tr key={p.id}>
                <td><Link className="link" href={`/dashboard/inventory/product/${p.product}`}>{p.product_name}</Link></td>
                <td className="text-right font-mono">{formatDozens(p.available_dozens)}</td><td>{formatDate(p.updated_at)}</td>
              </tr>))}</tbody>
          </table>
        )}
      </Card>
      <Card title={<span className="flex items-center gap-2"><Info size={16} /> Automation rules</span>}>
        <ul className="space-y-3">
          {AUTOMATION_RULES.map((r) => (
            <li key={r.trigger} className="text-sm">
              <Badge tone="blue">{r.module}</Badge> <b style={{ color: "var(--text-primary)" }}>{r.trigger}</b>
              <span className="block text-muted">{r.effect}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted">Dates default to today ({formatDate(todayISO())}). Entries cannot be dated in the future.</p>
      </Card>
    </div>
  );
}
