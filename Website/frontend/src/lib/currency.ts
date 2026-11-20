/**
 * Formatting helpers. Sales are in SAR, factory costs in PKR, quantities in
 * dozens. No exchange rate lives in the browser: conversions are done by the
 * API with the rate configured in Settings.
 */
import type { Currency } from "@/lib/api-contracts";

const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
const moneyFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return numberFormat.format(value);
}

export function formatMoney(value: number | null | undefined, currency: Currency | string = "PKR"): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const prefix = currency === "PKR" ? "Rs" : currency;
  const sign = value < 0 ? "−" : "";
  return `${sign}${prefix} ${moneyFormat.format(Math.abs(value))}`;
}

export function formatCompact(value: number | null | undefined, currency?: Currency | string): string {
  if (value === null || value === undefined) return "—";
  const abs = Math.abs(value);
  const prefix = currency ? `${currency === "PKR" ? "Rs" : currency} ` : "";
  const sign = value < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${prefix}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${prefix}${numberFormat.format(abs)}`;
}

export function formatDozens(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${formatNumber(value)} dz`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function timeAgo(value: string): string {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days < 30 ? `${days}d ago` : formatDate(value);
}

/** Today's date as YYYY-MM-DD in the browser's local time zone. */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function monthISO(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
