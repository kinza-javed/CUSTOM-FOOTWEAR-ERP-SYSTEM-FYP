import api from "@/lib/api";
import type { AllocationPreview, InvoiceInput, InvoiceLineInput, OrderDetail, OrderStatus, Payment, PaymentMethod } from "@/lib/api-contracts";

export const OrdersAPI = {
  createInvoice: async (data: InvoiceInput) => (await api.post<OrderDetail>("/orders/create/", data)).data,
  previewAllocation: async (items: InvoiceLineInput[], allow_smart_skip = true) =>
    (await api.post<AllocationPreview[]>("/orders/preview-allocation/", { items, allow_smart_skip })).data,
  updateNotes: async (id: string, data: { notes?: string; due_date?: string | null; expected_delivery?: string | null }) =>
    (await api.patch<OrderDetail>(`/orders/${id}/`, data)).data,
  changeStatus: async (id: string, status: OrderStatus, notes = "") =>
    (await api.post<OrderDetail>(`/orders/${id}/status/`, { status, notes })).data,
  recordPayment: async (id: string, data: { amount: number; payment_date?: string; payment_method?: PaymentMethod; reference_number?: string; notes?: string }) =>
    (await api.post<Payment>(`/orders/${id}/payments/`, data)).data,
  voidPayment: async (paymentId: string, reason: string) =>
    (await api.post<Payment>(`/orders/payments/${paymentId}/void/`, { reason })).data,
};
