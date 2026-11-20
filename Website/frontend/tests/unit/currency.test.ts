import { afterEach, describe, expect, it, vi } from "vitest";

import { formatCompact, formatDate, formatDozens, formatMoney, formatNumber, monthISO, timeAgo, todayISO } from "@/lib/currency";

describe("formatMoney", () => {
  it("prefixes PKR amounts with Rs and always shows two decimals", () => {
    expect(formatMoney(1234.5, "PKR")).toBe("Rs 1,234.50");
  });
  it("uses the currency code for SAR", () => {
    expect(formatMoney(99, "SAR")).toBe("SAR 99.00");
  });
  it("puts the minus sign before the currency for negatives", () => {
    expect(formatMoney(-50, "SAR")).toBe("−SAR 50.00");
  });
  it("renders a dash for missing values instead of 0", () => {
    expect(formatMoney(null)).toBe("—");
    expect(formatMoney(undefined)).toBe("—");
    expect(formatMoney(Number.NaN)).toBe("—");
  });
  it("rounds to two decimals", () => {
    expect(formatMoney(0.005 + 10.004, "PKR")).toBe("Rs 10.01");
  });
});

describe("number helpers", () => {
  it("formats plain numbers with grouping and up to two decimals", () => {
    expect(formatNumber(1234567.891)).toBe("1,234,567.89");
    expect(formatNumber(null)).toBe("—");
  });
  it("formats dozens with the dz unit", () => {
    expect(formatDozens(12.5)).toBe("12.5 dz");
    expect(formatDozens(undefined)).toBe("—");
  });
  it("compacts thousands and millions", () => {
    expect(formatCompact(950)).toBe("950");
    expect(formatCompact(12_300, "SAR")).toBe("SAR 12.3K");
    expect(formatCompact(-2_500_000, "PKR")).toBe("−Rs 2.5M");
  });
});

describe("dates", () => {
  afterEach(() => vi.useRealTimers());

  it("formats ISO dates as day month year and keeps unparseable input", () => {
    expect(formatDate("2026-03-05")).toBe("05 Mar 2026");
    expect(formatDate("not-a-date")).toBe("not-a-date");
    expect(formatDate(null)).toBe("—");
  });
  it("returns today and the current month in local time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 9, 23, 30));
    expect(todayISO()).toBe("2026-01-09");
    expect(monthISO()).toBe("2026-01");
  });
  it("describes elapsed time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:00:00Z"));
    expect(timeAgo("2026-06-01T11:59:30Z")).toBe("just now");
    expect(timeAgo("2026-06-01T11:15:00Z")).toBe("45m ago");
    expect(timeAgo("2026-06-01T07:00:00Z")).toBe("5h ago");
    expect(timeAgo("2026-05-29T12:00:00Z")).toBe("3d ago");
  });
});
