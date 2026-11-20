"use client";

import { Boxes, FileSpreadsheet, FileText, Receipt, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ReportTile } from "@/components/report-template";
import { Card, EmptyState, ErrorState, PageHeader, Spinner, StatCard, Tabs, TextInput } from "@/components/ui";
import type { MasterRow } from "@/lib/api-contracts";
import { formatCompact, formatDate, formatMoney, formatNumber } from "@/lib/currency";
import { downloadPdf, exportTable } from "@/lib/export-utils";
import { useMasterReport, useProductProfitability, useSalesAnalytics } from "@/lib/hooks";

type Tab = "sales" | "balances" | "profitability" | "downloads";
const tooltipStyle = { background: "var(--bg-secondary)", border: "1px solid var(--border-default)" };

export default function ReportsPage() {
  const [tab, setTab] = useState<Tab>("sales");
  const [range, setRange] = useState({ date_from: "", date_to: "" });
  return (
    <>
      <PageHeader title="Reports & analytics" subtitle="Every figure is calculated from recorded invoices, payments and ledgers."
        actions={<div className="flex gap-2">
          <TextInput label="From" type="date" value={range.date_from} onChange={(v) => setRange({ ...range, date_from: v })} />
          <TextInput label="To" type="date" value={range.date_to} onChange={(v) => setRange({ ...range, date_to: v })} />
        </div>} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: "sales", label: "Sales analysis" }, { value: "balances", label: "Receivables & payables" },
        { value: "profitability", label: "Product profitability" }, { value: "downloads", label: "Downloads" },
      ]} />
      {tab === "sales" && <SalesTab range={range} />}
      {tab === "balances" && <BalancesTab />}
      {tab === "profitability" && <ProfitabilityTab range={range} />}
      {tab === "downloads" && <DownloadsTab range={range} />}
    </>
  );
}

function SalesTab({ range }: { range: { date_from: string; date_to: string } }) {
  const { data, error, isLoading } = useSalesAnalytics(range);
  if (error) return <ErrorState error={error} />;
  if (isLoading && !data) return <Spinner />;
  if (!data) return null;
  return (
    <>
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Revenue" value={formatMoney(data.totals.revenue_sar, "SAR")} tone="blue" />
        <StatCard label="Dozens sold" value={formatNumber(data.totals.dozens)} tone="emerald" />
        <StatCard label="Invoices" value={formatNumber(data.totals.invoices)} tone="violet" />
      </div>
      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Monthly trend (last 12 months)">
          {data.monthly_trend.length === 0 ? <EmptyState title="No sales yet" /> : (
            <div className="h-64"><ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}>
              <LineChart data={data.monthly_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="month" stroke="var(--text-tertiary)" fontSize={12} />
                <YAxis stroke="var(--text-tertiary)" fontSize={12} tickFormatter={(v) => formatCompact(Number(v))} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => n === "dozens" ? [`${v} dz`, "Dozens"] : [formatMoney(Number(v), "SAR"), "Revenue"]} />
                <Line type="monotone" dataKey="revenue_sar" stroke="#3B82F6" strokeWidth={2} />
                <Line type="monotone" dataKey="dozens" stroke="#10B981" strokeWidth={2} yAxisId={0} />
              </LineChart>
            </ResponsiveContainer></div>
          )}
        </Card>
        <Card title="Seasonality (all years, dozens by month)">
          <div className="h-64"><ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}>
            <BarChart data={data.seasonality}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
              <XAxis dataKey="month" stroke="var(--text-tertiary)" fontSize={12} />
              <YAxis stroke="var(--text-tertiary)" fontSize={12} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} dz`, "Dozens"]} />
              <Bar dataKey="dozens" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer></div>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Best sellers" padded={false}>
          {!data.best_sellers.length ? <EmptyState title="No sales in this period" /> : (
            <table className="data-table"><thead><tr><th>Product</th><th className="text-right">Dozens</th><th className="text-right">Revenue (SAR)</th></tr></thead>
              <tbody>{data.best_sellers.map((b) => (
                <tr key={b.product_id}><td><Link className="link" href={`/dashboard/inventory/product/${b.product_id}`}>{b.product_name}</Link>
                  <span className="block text-xs text-muted">{b.category}</span></td>
                  <td className="text-right font-mono">{b.dozens}</td><td className="text-right font-mono">{formatNumber(b.revenue_sar)}</td></tr>))}</tbody></table>
          )}
        </Card>
        <Card title="Top buyers" padded={false}>
          {!data.top_buyers.length ? <EmptyState title="No buyers in this period" /> : (
            <table className="data-table"><thead><tr><th>Buyer</th><th className="text-right">Invoices</th><th className="text-right">Revenue (SAR)</th><th>Last purchase</th></tr></thead>
              <tbody>{data.top_buyers.map((b) => (
                <tr key={b.buyer_id ?? b.buyer_name}>
                  <td>{b.buyer_id ? <Link className="link" href={`/dashboard/sales/buyer/${b.buyer_id}`}>{b.buyer_name}</Link> : b.buyer_name}</td>
                  <td className="text-right font-mono">{b.invoices}</td><td className="text-right font-mono">{formatNumber(b.revenue_sar)}</td><td>{formatDate(b.last_purchase)}</td></tr>))}</tbody></table>
          )}
        </Card>
        <Card title="Sales by category" padded={false}>
          {!data.by_category.length ? <EmptyState title="No data" /> : (
            <table className="data-table"><thead><tr><th>Category</th><th className="text-right">Dozens</th><th className="text-right">Revenue (SAR)</th></tr></thead>
              <tbody>{data.by_category.map((c) => <tr key={c.category}><td>{c.category}</td><td className="text-right font-mono">{c.dozens}</td>
                <td className="text-right font-mono">{formatNumber(c.revenue_sar)}</td></tr>)}</tbody></table>
          )}
        </Card>
        <Card title="Slow movers (in stock, no sale for 60+ days)" padded={false}>
          {!data.slow_movers.length ? <EmptyState title="No slow movers" /> : (
            <table className="data-table"><thead><tr><th>Product</th><th className="text-right">Stock</th><th>Last sale</th></tr></thead>
              <tbody>{data.slow_movers.map((s) => <tr key={s.product_id}><td><Link className="link" href={`/dashboard/inventory/product/${s.product_id}`}>{s.product_name}</Link></td>
                <td className="text-right font-mono">{s.stock_dz} dz</td><td>{s.last_sale_date ? `${formatDate(s.last_sale_date)} (${s.days_since_sale} days)` : "Never sold"}</td></tr>)}</tbody></table>
          )}
        </Card>
      </div>
    </>
  );
}

function BalanceTable({ title, rows, href }: { title: string; rows: MasterRow[]; href: (id: string) => string }) {
  const open = rows.filter((r) => r.balance !== 0);
  return (
    <Card title={title} padded={false}>
      {!open.length ? <EmptyState title="All settled" /> : (
        <table className="data-table"><thead><tr><th>Name</th><th className="text-right">Charged</th><th className="text-right">Paid</th><th className="text-right">Balance</th></tr></thead>
          <tbody>{open.map((r) => (
            <tr key={r.id}><td><Link className="link" href={href(r.id)}>{r.name}</Link>{r.company && <span className="block text-xs text-muted">{r.company}</span>}</td>
              <td className="text-right font-mono">{formatNumber(r.charged)}</td><td className="text-right font-mono">{formatNumber(r.paid)}</td>
              <td className={`text-right font-mono font-semibold ${r.balance > 0 ? "text-neg" : "text-pos"}`}>{formatMoney(r.balance, r.currency)}</td></tr>))}</tbody></table>
      )}
    </Card>
  );
}

function BalancesTab() {
  const { data, error, isLoading } = useMasterReport();
  if (error) return <ErrorState error={error} />;
  if (isLoading && !data) return <Spinner />;
  if (!data) return null;
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Buyers owe us" value={formatMoney(data.overview.accounts_receivable_sar, "SAR")} tone="blue" />
        <StatCard label="We owe (PKR)" value={formatMoney(data.overview.accounts_payable_pkr, "PKR")} tone="rose" hint="Workers + suppliers" />
        <StatCard label="We owe (SAR)" value={formatMoney(data.overview.accounts_payable_sar, "SAR")} tone="amber" hint="Salesmen" />
        <StatCard label="Net position" value={formatMoney(data.overview.net_position_pkr, "PKR")}
          tone={(data.overview.net_position_pkr ?? 0) >= 0 ? "emerald" : "rose"} hint={data.exchange_rate_sar_to_pkr ? `at ${data.exchange_rate_sar_to_pkr} PKR/SAR` : "Set the exchange rate"} />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <BalanceTable title="Buyers (SAR)" rows={data.buyers} href={(id) => `/dashboard/sales/buyer/${id}`} />
        <BalanceTable title="Workers (PKR)" rows={data.workers} href={(id) => `/dashboard/production/worker/${id}`} />
        <BalanceTable title="Suppliers (PKR)" rows={data.suppliers} href={(id) => `/dashboard/records/${id}`} />
        <BalanceTable title="Salesmen (SAR)" rows={data.salesmen} href={(id) => `/dashboard/records/${id}`} />
      </div>
    </>
  );
}

function ProfitabilityTab({ range }: { range: { date_from: string; date_to: string } }) {
  const { data, error, isLoading } = useProductProfitability(range);
  if (error) return <ErrorState error={error} />;
  if (isLoading && !data) return <Spinner />;
  if (!data) return null;
  return (
    <Card padded={false}>
      <p className="callout m-5">Uses the standard cost per dozen saved on each product (material + labour + shipping + overhead) against actual invoice revenue
        {data.rate_configured ? ` converted at ${data.exchange_rate_sar_to_pkr} PKR/SAR.` : ". Set the exchange rate in Settings to see profit."}</p>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Product</th><th className="text-right">Dozens sold</th><th className="text-right">Revenue (SAR)</th><th className="text-right">Revenue (PKR)</th>
          <th className="text-right">Std cost (PKR)</th><th className="text-right">Profit (PKR)</th><th className="text-right">Margin</th></tr></thead>
        <tbody>{data.products.map((p) => (
          <tr key={p.product_id}>
            <td><Link className="link" href={`/dashboard/inventory/product/${p.product_id}`}>{p.product_name}</Link><span className="block text-xs text-muted">{p.category}</span></td>
            <td className="text-right font-mono">{p.dozens_sold}</td><td className="text-right font-mono">{formatNumber(p.revenue_sar)}</td>
            <td className="text-right font-mono">{formatNumber(p.revenue_pkr)}</td><td className="text-right font-mono">{formatNumber(p.standard_cost_pkr)}</td>
            <td className={`text-right font-mono font-semibold ${(p.profit_pkr ?? 0) >= 0 ? "text-pos" : "text-neg"}`}>{formatNumber(p.profit_pkr)}</td>
            <td className="text-right font-mono">{p.margin_percent !== null ? `${p.margin_percent}%` : "—"}</td>
          </tr>))}</tbody>
      </table></div>
    </Card>
  );
}

function DownloadsTab({ range }: { range: { date_from: string; date_to: string } }) {
  const params = Object.fromEntries(Object.entries(range).filter(([, v]) => v)) as Record<string, string>;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <ReportTile icon={<FileText size={18} />} title="Profit & loss statement" description="All cost sources against revenue for the selected dates (or all time)."
        actions={[{ label: "PDF", run: () => downloadPdf("profit-loss/", "profit_and_loss.pdf", { period: "all", ...params }) }]} />
      <ReportTile icon={<Boxes size={18} />} title="Inventory" description="Stock by variant and location with prices and standard costs."
        actions={[{ label: "PDF summary", run: () => downloadPdf("inventory/", "inventory_summary.pdf") },
          { label: "Excel", run: () => exportTable("products", "xlsx") }, { label: "CSV", run: () => exportTable("products", "csv") }]} />
      <ReportTile icon={<Receipt size={18} />} title="Invoices" description="Every invoice with status, totals and balance in the selected dates."
        actions={[{ label: "Excel", run: () => exportTable("orders", "xlsx", params) }, { label: "CSV", run: () => exportTable("orders", "csv", params) }]} />
      <ReportTile icon={<Users size={18} />} title="Directory with balances" description="All contacts with charged, paid and balance figures."
        actions={[{ label: "Excel", run: () => exportTable("contacts", "xlsx") }, { label: "CSV", run: () => exportTable("contacts", "csv") }]} />
      <ReportTile icon={<FileSpreadsheet size={18} />} title="Production log" description="Piece-rate entries with worker earnings."
        actions={[{ label: "Excel", run: () => exportTable("production", "xlsx", params) }, { label: "CSV", run: () => exportTable("production", "csv", params) }]} />
      <ReportTile icon={<FileSpreadsheet size={18} />} title="Other expenses" description="General expenses by category and currency."
        actions={[{ label: "Excel", run: () => exportTable("expenses", "xlsx", params) }, { label: "CSV", run: () => exportTable("expenses", "csv", params) }]} />
    </div>
  );
}
