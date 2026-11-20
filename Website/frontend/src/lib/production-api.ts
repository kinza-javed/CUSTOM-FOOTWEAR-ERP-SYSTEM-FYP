import api from "@/lib/api";
import type { Operation, ProductionLog, WorkerPayment } from "@/lib/api-contracts";

export const ProductionAPI = {
  createLog: async (data: { worker: string; product_variant: string; operation: string; quantity_dozens: number; rate_per_dozen?: number; date?: string; notes?: string }) =>
    (await api.post<ProductionLog>("/production/logs/", data)).data,
  voidLog: async (id: number, reason: string) => (await api.post<ProductionLog>(`/production/logs/${id}/void/`, { reason })).data,
  createPayment: async (data: { worker: string; amount: number; date?: string; is_advance?: boolean; notes?: string }) =>
    (await api.post<WorkerPayment>("/production/payments/", data)).data,
  voidPayment: async (id: number, reason: string) =>
    (await api.post<WorkerPayment>(`/production/payments/${id}/void/`, { reason })).data,
  createOperation: async (data: Partial<Operation>) => (await api.post<Operation>("/production/operations/", data)).data,
  updateOperation: async (id: string, data: Partial<Operation>) =>
    (await api.patch<Operation>(`/production/operations/${id}/`, data)).data,
};
