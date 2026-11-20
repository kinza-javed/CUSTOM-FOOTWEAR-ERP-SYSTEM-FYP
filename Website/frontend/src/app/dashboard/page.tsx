"use client";

import { AlertTriangle, Boxes, DollarSign, Factory, Package, Ship, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Badge, Card, EmptyState, ErrorState, PageHeader, Spinner, StatCard } from "@/components/ui";
import { useAuthStore } from "@/lib/auth-store";
import { formatCompact, formatDozens, formatMoney, formatNumber, timeAgo } from "@/lib/currency";
import { useDashboardStats, useSalesAnalytics } from "@/lib/hooks";

const ACTIVITY_TONE = { invoice: "blue", production: "violet", stock: "emerald" } as const;

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { data, error, isLoading, mutate } = useDashboardStats();
  const { data: sales } = useSalesAnalytics();

  if (isLoading && !data) return <Spinner />;
  if (error || !data) return <ErrorState error={error} onRetry={() => mutate()} />;

  const { inventory: inv, sales: s, profit_last_30_days: pl } = data;
  const stockByLocation = [
    { name: "Pakistan", dozens: inv.stock_pk },
    { name: "In transit", dozens: inv.stock_transit },
    { name: "KSA", dozens: inv.stock_ksa },
  ];

  return (
    <>
      <PageHeader title={`Welcome back${user ? `, ${user.first_name}` : ""}`}
        subtitle="Live figures from production, stock, sales and finance." />

      {!pl.rate_configured && (
        <div className="callout callout-warning mb-5">
          The SAR → PKR exchange rate is not set, so profit cannot be calculated.{" "}
          <Link href="/dashboard/settings" className="link">Set it in Settings</Link>.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Sales (last 30 days)" value={formatMoney(s.last_30_days_billed, "SAR")}
          hint={`${s.last_30_days_invoices} invoices`} icon={<DollarSign size={20} />} tone="blue" href="/dashboard/sales" />
        <StatCard label="Receivable from buyers" value={formatMoney(s.outstanding, "SAR")}
          hint={s.overdue_invoices ? `${s.overdue_invoices} overdue` : "Nothing overdue"} icon={<Wallet size={20} />}
          tone={s.overdue_invoices ? "rose" : "emerald"} href="/dashboard/sales" />
        <StatCard label="Net profit (30 days)" value={formatMoney(pl.net_profit_pkr, "PKR")}
          hint={pl.revenue_pkr !== null ? `Revenue ${formatCompact(pl.revenue_pkr, "PKR")} · Costs ${formatCompact(pl.total_costs_pkr, "PKR")}` : "Exchange rate required"}
          icon={<TrendingUp size={20} />} tone={(pl.net_profit_pkr ?? 0) >= 0 ? "emerald" : "rose"} href="/dashboard/finance" />
        <StatCard label="Stock on hand" value={formatDozens(inv.total_stock)}
          hint={`${inv.total_products} products · ${inv.total_variants} variants`} icon={<Boxes size={20} />} tone="violet"
          href="/dashboard/inventory" />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Stock by location (dozens)" className="lg:col-span-1">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}>
              <BarChart data={stockByLocation}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" stroke="var(--text-tertiary)" fontSize={12} />
                <YAxis stroke="var(--text-tertiary)" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)" }}
                  formatter={(v) => [formatDozens(Number(v)), "Stock"]} />
                <Bar dataKey="dozens" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 flex items-center gap-2 text-xs" style={{ color: "var(--text-tertiary)" }}>
            <Ship size={14} /> {inv.shipments_in_transit} shipment(s) currently in transit
          </p>
        </Card>

        <Card title="Monthly sales (SAR)" className="lg:col-span-2">
          {sales && sales.monthly_trend.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}>
                <BarChart data={sales.monthly_trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="month" stroke="var(--text-tertiary)" fontSize={12} />
                  <YAxis stroke="var(--text-tertiary)" fontSize={12} tickFormatter={(v) => formatCompact(Number(v))} />
                  <Tooltip contentStyle={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)" }}
                    formatter={(v, name) => name === "revenue_sar" ? [formatMoney(Number(v), "SAR"), "Revenue"] : [formatDozens(Number(v)), "Dozens"]} />
                  <Bar dataKey="revenue_sar" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyState title="No sales yet" message="Create the first invoice in Sales to see the trend." />}
        </Card>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Recent activity" className="lg:col-span-2" padded={false}>
          {data.recent_activity.length === 0 ? <EmptyState title="No activity yet" /> : (
            <ul>
              {data.recent_activity.map((a, i) => (
                <li key={`${a.time}-${i}`} style={{ borderTop: "1px solid var(--border-subtle)" }}>
                  <Link href={a.link} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-[var(--bg-hover)]">
                    <span className="flex min-w-0 items-center gap-3">
                      <Badge tone={ACTIVITY_TONE[a.type]}>{a.type}</Badge>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium" style={{ color: "var(--text-primary)" }}>{a.title}</span>
                        <span className="block truncate text-xs" style={{ color: "var(--text-tertiary)" }}>{a.detail}</span>
                      </span>
                    </span>
                    <span className="flex-shrink-0 text-right">
                      <span className="block font-mono text-sm" style={{ color: "var(--text-primary)" }}>
                        {a.currency === "dz" ? `${a.amount > 0 ? "+" : ""}${formatNumber(a.amount)} dz` : formatMoney(a.amount, a.currency)}
                      </span>
                      <span className="block text-xs" style={{ color: "var(--text-tertiary)" }}>{timeAgo(a.time)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Low stock" actions={<Badge tone={inv.low_stock_count ? "rose" : "emerald"}>{inv.low_stock_count}</Badge>}>
          {inv.low_stock_items.length === 0 ? (
            <p className="flex items-center gap-2 text-sm" style={{ color: "var(--text-tertiary)" }}><Package size={16} /> Every product is above its minimum.</p>
          ) : (
            <ul className="space-y-3">
              {inv.low_stock_items.map((p) => (
                <li key={p.id}>
                  <Link href={`/dashboard/inventory/product/${p.id}`} className="flex items-center justify-between text-sm hover:underline">
                    <span className="flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                      <AlertTriangle size={14} style={{ color: "var(--accent-rose)" }} /> {p.name}
                    </span>
                    <span className="font-mono" style={{ color: "var(--text-secondary)" }}>{p.stock} / {p.threshold} dz</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href="/dashboard/production" className="btn btn-ghost btn-sm mt-5 w-full"><Factory size={14} /> Log production</Link>
        </Card>
      </div>
    </>
  );
}
