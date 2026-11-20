import api from "@/lib/api";
import type { MarketInsight } from "@/lib/api-contracts";

export const PredictionsAPI = {
  createInsight: async (data: Partial<MarketInsight>) => (await api.post<MarketInsight>("/predictions/market/", data)).data,
  deleteInsight: async (id: string) => api.delete(`/predictions/market/${id}/`),
};
