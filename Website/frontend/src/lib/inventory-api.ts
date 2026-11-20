import api from "@/lib/api";
import type { Category, Movement, Product, ProductInput, RawMaterial, Shipment, Variant } from "@/lib/api-contracts";

export const InventoryAPI = {
  createCategory: async (name: string) => (await api.post<Category>("/inventory/categories/", { name })).data,
  createProduct: async (data: ProductInput) => (await api.post<Product>("/inventory/products/", data)).data,
  updateProduct: async (id: string, data: Partial<ProductInput>) =>
    (await api.patch<Product>(`/inventory/products/${id}/`, data)).data,
  archiveProduct: async (id: string) => api.delete(`/inventory/products/${id}/`),
  createVariant: async (data: { product: string; size: string; color: string; color_hex?: string; shoe_model?: string }) =>
    (await api.post<Variant>("/inventory/variants/", data)).data,
  updateVariant: async (id: string, data: Partial<Variant>) =>
    (await api.patch<Variant>(`/inventory/variants/${id}/`, data)).data,
  archiveVariant: async (id: string) => api.delete(`/inventory/variants/${id}/`),
  adjustStock: async (variantId: string, data: { quantity: number; reason: string; location: "PK" | "KSA"; notes?: string }) =>
    (await api.post<Movement>(`/inventory/variants/${variantId}/adjust-stock/`, data)).data,
  dispatchShipment: async (data: {
    items: { variant_id: string; quantity_dozens: number }[];
    shipment_cost_per_dozen_sar?: number | null;
    departure_date?: string;
    notes?: string;
  }) => (await api.post<Shipment>("/inventory/shipments/", data)).data,
  receiveShipment: async (id: string, arrival_date?: string) =>
    (await api.post<Shipment>(`/inventory/shipments/${id}/arrive/`, arrival_date ? { arrival_date } : {})).data,
  createMaterial: async (data: Partial<RawMaterial>) => (await api.post<RawMaterial>("/inventory/materials/", data)).data,
  updateMaterial: async (id: string, data: Partial<RawMaterial>) =>
    (await api.patch<RawMaterial>(`/inventory/materials/${id}/`, data)).data,
  archiveMaterial: async (id: string) => api.delete(`/inventory/materials/${id}/`),
};
