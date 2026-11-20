import { date, money, num, parseAmount, todayISO } from "@/lib/format";

describe("money", () => {
  it("formats PKR with Rs and SAR with its code", () => {
    expect(money(1500)).toBe("Rs 1,500.00");
    expect(money(12.5, "SAR")).toBe("SAR 12.50");
  });
  it("shows negatives with a leading minus and missing values as a dash", () => {
    expect(money(-3, "SAR")).toBe("−SAR 3.00");
    expect(money(null)).toBe("—");
    expect(money(Number.NaN)).toBe("—");
  });
});

describe("num and date", () => {
  it("formats numbers and dates", () => {
    expect(num(1234.567)).toBe("1,234.57");
    expect(num(undefined)).toBe("—");
    expect(date("2026-11-19")).toBe("19 Nov 2026");
    expect(date("garbage")).toBe("garbage");
  });
  it("returns today as YYYY-MM-DD", () => {
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("parseAmount", () => {
  it.each([
    ["10", 10], ["10.5", 10.5], [" 1,250.75 ", 1250.75], ["0.01", 0.01],
  ])("accepts %p", (input, expected) => expect(parseAmount(input)).toBe(expected));

  it.each(["", "-5", "1.234", "abc", "1e3", "12..5", "Infinity"])("rejects %p", (input) => {
    expect(parseAmount(input)).toBeNaN();
  });
});
