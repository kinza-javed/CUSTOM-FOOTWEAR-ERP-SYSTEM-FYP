import type { OrderStatus, PaymentStatus } from "@/lib/api-contracts";

type Tone = "blue" | "emerald" | "amber" | "rose" | "violet" | "gray";

export const ORDER_STATUS_TONE: Record<OrderStatus, Tone> = {
  DRAFT: "gray", PENDING: "amber", CONFIRMED: "blue", PROCESSING: "violet", SHIPPED: "violet", DELIVERED: "emerald",
  CANCELLED: "rose", RETURNED: "rose",
};

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, Tone> = { PAID: "emerald", PARTIAL: "amber", UNPAID: "rose", OVERDUE: "rose" };

/** Allowed next statuses (mirrors VALID_TRANSITIONS in backend/apps/orders/services.py). */
export const NEXT_STATUSES: Partial<Record<OrderStatus, OrderStatus[]>> = {
  DRAFT: ["CONFIRMED", "CANCELLED"],
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"],
  PROCESSING: ["SHIPPED", "DELIVERED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
};
