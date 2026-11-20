export function money(value: number | null | undefined, currency = "PKR") {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const prefix = currency === "PKR" ? "Rs" : currency;
  const sign = value < 0 ? "−" : "";
  return `${sign}${prefix} ${Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function num(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function date(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Parse a positive decimal typed by the user; returns NaN when invalid. */
export function parseAmount(text: string) {
  const t = text.trim().replace(/,/g, "");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : Number.NaN;
}
