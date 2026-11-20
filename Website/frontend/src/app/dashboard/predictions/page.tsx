"use client";

import { Plus, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Line, LineChart, ResponsiveContainer, Tooltip } from "recharts";

import { refreshKeys } from "@/components/forms";
import { useToast } from "@/components/toast";
import {
  Badge, Card, ConfirmDialog, EmptyState, ErrorState, Modal, PageHeader, Segmented, SelectInput, Spinner, Tabs, TextArea, TextInput,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { MarketInsight } from "@/lib/api-contracts";
import { formatDate, formatMoney, todayISO } from "@/lib/currency";
import { useForecast, useInsights, useTrustScores } from "@/lib/hooks";
import { PredictionsAPI } from "@/lib/reports-api";

type Tab = "forecast" | "trust" | "market";

const METHOD_LABEL = { linear_trend: "Trend line", monthly_average: "Monthly average", no_sales: "No sales yet" } as const;
const RISK_TONE = { LOW: "emerald", MEDIUM: "amber", HIGH: "rose", NEW: "gray" } as const;

export default function PredictionsPage() {
  const [tab, setTab] = useState<Tab>("forecast");
  return (
    <>
      <PageHeader title="Predictions" subtitle="Statistical forecasts from your own sales and payment history — no guesswork, no random numbers." />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "forecast", label: "Demand forecast" }, { value: "trust", label: "Buyer trust scores" }, { value: "market", label: "Market notes" }]} />
      {tab === "forecast" && <ForecastTab />}
      {tab === "trust" && <TrustTab />}
      {tab === "market" && <MarketTab />}
    </>
  );
}

function ForecastTab() {
  const [months, setMonths] = useState("6");
  const { data, error, isLoading } = useForecast(Number(months));
  if (error) return <ErrorState error={error} />;
  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="max-w-2xl text-sm text-muted">
          A least-squares trend line is fitted to dozens sold in each of the last complete months. With fewer than three months of sales the
          monthly average is used. Confidence reflects how well the line fits and how many months had sales.
        </p>
        <Segmented value={months} onChange={setMonths} options={[{ value: "3", label: "3 months" }, { value: "6", label: "6 months" }, { value: "12", label: "12 months" }]} />
      </div>
      {isLoading && !data ? <Spinner /> : !data?.products.length ? <EmptyState title="No products" /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Product</th><th>History</th><th className="text-right">Sold</th><th className="text-right">Next 30 days</th><th>Trend</th>
            <th>Method</th><th className="text-right">Confidence</th><th className="text-right">Stock</th><th className="text-right">Restock</th><th>Top colours</th></tr></thead>
          <tbody>{data.products.map((p) => (
            <tr key={p.product_id}>
              <td><Link className="link" href={`/dashboard/inventory/product/${p.product_id}`}>{p.product_name}</Link><span className="block text-xs text-muted">{p.category}</span></td>
              <td><div className="h-8 w-28"><ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}><LineChart data={p.history}>
                <Tooltip contentStyle={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", fontSize: 11 }}
                  formatter={(v) => [`${v} dz`, ""]} labelFormatter={(_, payload) => payload?.[0]?.payload?.month ?? ""} />
                <Line type="monotone" dataKey="dozens" stroke="#3B82F6" strokeWidth={2} dot={false} />
              </LineChart></ResponsiveContainer></div></td>
              <td className="text-right font-mono">{p.total_sold_dz}</td>
              <td className="text-right font-mono font-semibold">{p.forecast_30_days_dz} dz</td>
              <td>{p.trend === "UP" ? <span className="text-pos inline-flex items-center gap-1"><TrendingUp size={14} /> +{p.trend_percent_per_month}%</span>
                : p.trend === "DOWN" ? <span className="text-neg inline-flex items-center gap-1"><TrendingDown size={14} /> {p.trend_percent_per_month}%</span>
                : <span className="text-muted">stable</span>}</td>
              <td>{METHOD_LABEL[p.method]}</td>
              <td className="text-right font-mono">{p.confidence_score}%</td>
              <td className="text-right font-mono">{p.current_stock_dz}</td>
              <td className="text-right">{p.recommended_restock_dz > 0 ? <Badge tone="amber">{p.recommended_restock_dz} dz</Badge> : <span className="text-muted">—</span>}</td>
              <td className="text-xs">{Object.entries(p.color_breakdown).slice(0, 3).map(([c, v]) => `${c} ${v}%`).join(", ") || "—"}</td>
            </tr>))}</tbody>
        </table></div>
      )}
    </Card>
  );
}

function TrustTab() {
  const { data, error, isLoading } = useTrustScores();
  if (error) return <ErrorState error={error} />;
  return (
    <Card padded={false}>
      <p className="callout m-5">
        Score = 60% on-time payment rate + 25% payment speed (versus the credit period) + 15% share of invoices not overdue.
        Buyers without a settled or overdue invoice are shown as New.
      </p>
      {isLoading && !data ? <Spinner /> : !data?.length ? <EmptyState title="No buyers yet" /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Buyer</th><th className="text-right">Score</th><th>Risk</th><th className="text-right">Invoices</th><th className="text-right">On time</th>
            <th className="text-right">Avg days to pay</th><th className="text-right">Overdue</th><th className="text-right">Outstanding</th><th className="text-right">Credit limit</th></tr></thead>
          <tbody>{data.map((t) => (
            <tr key={t.buyer_id}>
              <td><Link className="link" href={`/dashboard/sales/buyer/${t.buyer_id}`}>{t.buyer_name}</Link></td>
              <td className="text-right font-mono font-semibold">{t.score ?? "—"}</td>
              <td><Badge tone={RISK_TONE[t.risk_level]}>{t.risk_level.toLowerCase()}</Badge></td>
              <td className="text-right font-mono">{t.total_transactions}</td>
              <td className="text-right font-mono">{t.on_time_payment_rate !== null ? `${t.on_time_payment_rate}%` : "—"}</td>
              <td className="text-right font-mono">{t.avg_days_to_pay ?? "—"}</td>
              <td className={`text-right font-mono ${t.overdue_invoices ? "text-neg" : ""}`}>{t.overdue_invoices}</td>
              <td className="text-right font-mono">{formatMoney(t.outstanding_sar, "SAR")}</td>
              <td className="text-right font-mono">{t.credit_limit_sar ? formatMoney(t.credit_limit_sar, "SAR") : "—"}</td>
            </tr>))}</tbody>
        </table></div>
      )}
    </Card>
  );
}

function MarketTab() {
  const toast = useToast();
  const { data, error, isLoading } = useInsights();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<MarketInsight | null>(null);
  const [form, setForm] = useState({ insight_type: "EVENT", title: "", description: "", impact: "0", categories: "", date: todayISO(), source: "" });
  if (error) return <ErrorState error={error} />;
  return (
    <Card padded={false}>
      <div className="flex items-center justify-between gap-3 p-5">
        <p className="text-sm text-muted">Record outside information that may affect demand (regulation, competitors, seasons) and where it came from.</p>
        <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> New note</button>
      </div>
      {isLoading && !data ? <Spinner /> : !data?.results.length ? <EmptyState title="No market notes yet" /> : (
        <div className="grid grid-cols-1 gap-4 p-5 pt-0 md:grid-cols-2">
          {data.results.map((m) => (
            <div key={m.id} className="card">
              <div className="flex items-start justify-between gap-2">
                <div><Badge tone="blue">{m.type_display}</Badge>
                  <p className="mt-2 font-semibold" style={{ color: "var(--text-primary)" }}>{m.title}</p></div>
                <button className="top-navbar-action-btn" aria-label="Delete note" onClick={() => setDeleting(m)}><Trash2 size={16} /></button>
              </div>
              <p className="mt-2 text-sm" style={{ color: "var(--text-secondary)" }}>{m.description}</p>
              <p className="mt-3 text-xs text-muted">{formatDate(m.date_identified)} · estimated impact {m.impact_percentage > 0 ? "+" : ""}{m.impact_percentage}%
                {m.affected_categories.length ? ` · ${m.affected_categories.join(", ")}` : ""}{m.source ? ` · source: ${m.source}` : ""}</p>
            </div>
          ))}
        </div>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New market note" footer={<>
        <button className="btn btn-ghost btn-sm" onClick={() => setCreating(false)}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={!form.title.trim() || !form.description.trim()} onClick={async () => {
          try {
            await PredictionsAPI.createInsight({ insight_type: form.insight_type as MarketInsight["insight_type"], title: form.title, description: form.description,
              impact_percentage: Number(form.impact) || 0, affected_categories: form.categories.split(",").map((s) => s.trim()).filter(Boolean),
              date_identified: form.date, source: form.source });
            toast.success("Note saved"); setCreating(false); void refreshKeys("/predictions/market");
            setForm({ insight_type: "EVENT", title: "", description: "", impact: "0", categories: "", date: todayISO(), source: "" });
          } catch (e) { toast.error("Could not save", errorMessage(e)); }
        }}>Save</button>
      </>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectInput label="Type" value={form.insight_type} onChange={(v) => setForm({ ...form, insight_type: v })} options={[
            { value: "EVENT", label: "Season / event" }, { value: "GOVERNMENT", label: "Government / regulation" },
            { value: "COMPETITOR", label: "Competitor" }, { value: "SUPPLY_CHAIN", label: "Supply chain" }]} />
          <TextInput label="Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
          <TextInput label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required className="sm:col-span-2" />
          <TextInput label="Estimated impact on demand (%)" type="number" min={-100} max={1000} value={form.impact} onChange={(v) => setForm({ ...form, impact: v })} />
          <TextInput label="Affected categories" value={form.categories} onChange={(v) => setForm({ ...form, categories: v })} placeholder="Sandals, Slippers" />
          <TextInput label="Source" value={form.source} onChange={(v) => setForm({ ...form, source: v })} className="sm:col-span-2" />
        </div>
        <div className="mt-4"><TextArea label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} required /></div>
      </Modal>
      <ConfirmDialog open={!!deleting} title="Delete note" confirmLabel="Delete" message={`Delete "${deleting?.title}"?`} onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try { await PredictionsAPI.deleteInsight(deleting.id); toast.success("Deleted"); setDeleting(null); void refreshKeys("/predictions/market"); }
          catch (e) { toast.error("Could not delete", errorMessage(e)); }
        }} />
    </Card>
  );
}
