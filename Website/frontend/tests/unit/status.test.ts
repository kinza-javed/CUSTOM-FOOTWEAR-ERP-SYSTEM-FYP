import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { NEXT_STATUSES, ORDER_STATUS_TONE, PAYMENT_STATUS_TONE } from "@/lib/status";

/** Parse VALID_TRANSITIONS out of the Django service so the UI can never offer a move the API rejects. */
function backendTransitions(): Record<string, string[]> {
  const source = readFileSync(resolve(__dirname, "../../../backend/apps/orders/services.py"), "utf8");
  const block = source.match(/VALID_TRANSITIONS = \{([\s\S]*?)\n\}/);
  if (!block) throw new Error("VALID_TRANSITIONS not found in orders/services.py");
  const result: Record<string, string[]> = {};
  for (const line of block[1].split("\n")) {
    const m = line.match(/OrderStatus\.(\w+):\s*\((.*)\)/);
    if (m) result[m[1]] = [...m[2].matchAll(/OrderStatus\.(\w+)/g)].map((x) => x[1]);
  }
  return result;
}

describe("invoice status transitions", () => {
  it("mirror the backend VALID_TRANSITIONS exactly", () => {
    expect(NEXT_STATUSES).toEqual(backendTransitions());
  });
  it("never allow leaving a terminal state", () => {
    expect(NEXT_STATUSES.CANCELLED).toBeUndefined();
    expect(NEXT_STATUSES.RETURNED).toBeUndefined();
  });
  it("define a badge tone for every order and payment status", () => {
    expect(Object.keys(ORDER_STATUS_TONE).sort()).toEqual(
      ["CANCELLED", "CONFIRMED", "DELIVERED", "DRAFT", "PENDING", "PROCESSING", "RETURNED", "SHIPPED"]);
    expect(Object.keys(PAYMENT_STATUS_TONE).sort()).toEqual(["OVERDUE", "PAID", "PARTIAL", "UNPAID"]);
  });
});
