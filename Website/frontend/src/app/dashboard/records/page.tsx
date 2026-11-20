"use client";

import { LayoutGrid, List, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ExportButton } from "@/components/export-button";
import { CONTACT_TYPES, ContactFormModal } from "@/components/forms";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Segmented, Spinner, StatCard, Tabs } from "@/components/ui";
import type { Contact, ContactType } from "@/lib/api-contracts";
import { formatMoney } from "@/lib/currency";
import { useContactStats, useContacts } from "@/lib/hooks";

type TypeTab = ContactType | "ALL";

function BalanceCell({ c }: { c: Contact }) {
  const { balance, currency } = c.ledger;
  if (balance === 0) return <Badge tone="emerald">Settled</Badge>;
  const buyer = c.contact_type === "BUYER";
  const label = buyer ? (balance > 0 ? "owes us" : "credit") : (balance > 0 ? "we owe" : "advance");
  return <span className={`font-mono ${balance > 0 ? "text-neg" : "text-pos"}`}>{formatMoney(Math.abs(balance), currency)} <span className="text-xs text-muted">{label}</span></span>;
}

export default function DirectoryPage() {
  const router = useRouter();
  const [type, setType] = useState<TypeTab>("ALL");
  const [search, setSearch] = useState("");
  const [balance, setBalance] = useState<"" | "dues" | "clear">("");
  const [view, setView] = useState<"list" | "grid">("list");
  const [creating, setCreating] = useState(false);
  const { data: stats } = useContactStats();
  const { data, error, isLoading, mutate } = useContacts(type === "ALL" ? "" : type, { search, balance });

  return (
    <>
      <PageHeader title="Directory" subtitle="Buyers, workers, salesmen and suppliers with live account balances."
        actions={<>
          <ExportButton kind="contacts" />
          <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> New contact</button>
        </>} />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Receivable from buyers" value={formatMoney(stats?.receivable_sar, "SAR")} tone="blue" />
        <StatCard label="Owed to workers" value={formatMoney(stats?.payable_workers_pkr, "PKR")} tone="emerald" />
        <StatCard label="Owed to suppliers" value={formatMoney(stats?.payable_suppliers_pkr, "PKR")} tone="violet" />
        <StatCard label="Owed to salesmen" value={formatMoney(stats?.payable_salesmen_sar, "SAR")} tone="amber" />
      </div>

      <Tabs value={type} onChange={setType} tabs={[
        { value: "ALL", label: `All (${stats?.total_contacts ?? 0})` },
        ...CONTACT_TYPES.map((t) => ({ value: t.value as TypeTab, label: `${t.label}s (${stats?.counts[t.value] ?? 0})` })),
      ]} />

      <Card padded={false}>
        <div className="flex flex-wrap items-center gap-3 p-5">
          <div className="relative min-w-[220px] flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-tertiary)" }} />
            <input className="input-field input-sm pl-9" placeholder="Search name, phone, company, city…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Segmented value={balance} onChange={setBalance} options={[{ value: "", label: "All" }, { value: "dues", label: "Open balance" }, { value: "clear", label: "Settled" }]} />
          <div className="segmented">
            <button className={view === "list" ? "active" : ""} onClick={() => setView("list")} aria-label="List view"><List size={14} /></button>
            <button className={view === "grid" ? "active" : ""} onClick={() => setView("grid")} aria-label="Grid view"><LayoutGrid size={14} /></button>
          </div>
        </div>

        {error ? <div className="p-5"><ErrorState error={error} onRetry={() => mutate()} /></div>
          : isLoading && !data ? <Spinner />
          : !data?.results.length ? <EmptyState title="No contacts found" action={<button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>Add contact</button>} />
          : view === "list" ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Name</th><th>Type</th><th>Phone</th><th>City</th><th className="text-right">Balance</th></tr></thead>
                <tbody>
                  {data.results.map((c) => (
                    <tr key={c.id} className="cursor-pointer" onClick={() => router.push(`/dashboard/records/${c.id}`)}>
                      <td><span className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: c.avatar_color }}>{c.initials}</span>
                        <span>{c.full_name}{c.company_name && <span className="block text-xs text-muted">{c.company_name}</span>}</span>
                      </span></td>
                      <td>{c.contact_type_display}{c.contact_type === "WORKER" && !c.worker_is_active && <> <Badge tone="gray">left</Badge></>}</td>
                      <td>{c.phone_primary || "—"}</td>
                      <td>{c.city || "—"}</td>
                      <td className="text-right"><BalanceCell c={c} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
              {data.results.map((c) => (
                <Link key={c.id} href={`/dashboard/records/${c.id}`} className="card block hover:border-[var(--accent-blue)]">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: c.avatar_color }}>{c.initials}</span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold" style={{ color: "var(--text-primary)" }}>{c.full_name}</p>
                      <p className="truncate text-xs text-muted">{[c.contact_type_display, c.city].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-sm"><span className="text-muted">Balance</span><BalanceCell c={c} /></div>
                </Link>
              ))}
            </div>
          )}
      </Card>

      <ContactFormModal open={creating} onClose={() => setCreating(false)} defaultType={type === "ALL" ? "BUYER" : type}
        onSaved={(c) => router.push(`/dashboard/records/${c.id}`)} />
    </>
  );
}
