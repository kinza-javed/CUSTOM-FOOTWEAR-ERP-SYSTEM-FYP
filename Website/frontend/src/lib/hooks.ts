/**
 * SWR data hooks. Keys are API paths, so `mutate(path)` refreshes a view after a change.
 */
import useSWR, { type SWRConfiguration } from "swr";

import api from "@/lib/api";
import type {
  AuditLogEntry, Category, Company, Contact, ContactStats, ContactType, DashboardStats, Expense, Forecast,
  InventoryStats, Loan, MarketInsight, MasterReport, Movement, Operation, Order, OrderDetail, OrderStats, Paginated,
  Payment, Product, ProductionLog, ProductProfitability, ProfitLoss, RawMaterial, SalesAnalytics, SalesmanEntry,
  Shipment, Statement, SupplierPayment, SupplierPurchase, TrustScore, UpperPool, User, Variant, WorkerPayment,
} from "@/lib/api-contracts";

export const swrConfig: SWRConfiguration = {
  revalidateOnFocus: false,
  dedupingInterval: 3000,
  errorRetryCount: 1,
  keepPreviousData: true,
};

export const fetcher = async <T,>(url: string): Promise<T> => (await api.get<T>(url)).data;

/** Build "/path/?a=1&b=2", dropping empty values. */
export function withQuery(path: string, params: Record<string, string | number | boolean | undefined | null> = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  });
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

function useApi<T>(key: string | null, config?: SWRConfiguration) {
  return useSWR<T>(key, fetcher, { ...swrConfig, ...config });
}

type Q = Record<string, string | number | boolean | undefined | null>;

// Core
export const useDashboardStats = () => useApi<DashboardStats>("/core/dashboard/stats/", { refreshInterval: 60000 });
export const useCompany = () => useApi<Company>("/core/company/");
export const useAuditLogs = (q: Q = {}) => useApi<Paginated<AuditLogEntry>>(withQuery("/core/audit-logs/", q));
export const useUsers = () => useApi<Paginated<User>>("/auth/users/?page_size=200");

// Inventory
export const useCategories = () => useApi<Category[]>("/inventory/categories/");
export const useProducts = (q: Q = {}) => useApi<Paginated<Product>>(withQuery("/inventory/products/", { page_size: 200, ...q }));
export const useProduct = (id: string | null) => useApi<Product>(id ? `/inventory/products/${id}/` : null);
export const useVariants = (q: Q = {}) => useApi<Paginated<Variant>>(withQuery("/inventory/variants/", { page_size: 500, ...q }));
export const useInventoryStats = () => useApi<InventoryStats>("/inventory/stats/");
export const useMovements = (q: Q = {}) => useApi<Paginated<Movement>>(withQuery("/inventory/movements/", { page_size: 50, ...q }));
export const useShipments = (q: Q = {}) => useApi<Paginated<Shipment>>(withQuery("/inventory/shipments/", { page_size: 50, ...q }));
export const useMaterials = () => useApi<Paginated<RawMaterial>>("/inventory/materials/?page_size=200");

// Sales
export const useOrders = (q: Q = {}, enabled = true) =>
  useApi<Paginated<Order>>(enabled ? withQuery("/orders/", { page_size: 50, ...q }) : null);
export const useOrder = (id: string | null) => useApi<OrderDetail>(id ? `/orders/${id}/` : null);
export const useOrderStats = () => useApi<OrderStats>("/orders/stats/");
export const usePayments = (q: Q = {}) => useApi<Paginated<Payment>>(withQuery("/finance/payments/", { page_size: 50, ...q }));

// Directory
export const useContacts = (type?: ContactType | "", q: Q = {}) =>
  useApi<Paginated<Contact>>(withQuery("/records/contacts/", { page_size: 500, type, ...q }));
export const useContact = (id: string | null) => useApi<Contact>(id ? `/records/contacts/${id}/` : null);
export const useStatement = (id: string | null, q: Q = {}) =>
  useApi<Statement>(id ? withQuery(`/records/contacts/${id}/statement/`, q) : null);
export const useContactStats = () => useApi<ContactStats>("/records/stats/");

// Production
export const useOperations = () => useApi<Operation[]>("/production/operations/");
export const useProductionLogs = (q: Q = {}) =>
  useApi<Paginated<ProductionLog>>(withQuery("/production/logs/", { page_size: 50, ...q }));
export const useWorkerPayments = (q: Q = {}) =>
  useApi<Paginated<WorkerPayment>>(withQuery("/production/payments/", { page_size: 50, ...q }));
export const useUpperPools = () => useApi<UpperPool[]>("/production/upper-pools/");

// Finance
export const useProfitLoss = (q: Q) => useApi<ProfitLoss>(withQuery("/finance/profit-loss/", q));
export const useExpenses = (q: Q = {}) => useApi<Paginated<Expense>>(withQuery("/finance/expenses/", { page_size: 50, ...q }));
export const useSupplierPurchases = (q: Q = {}) =>
  useApi<Paginated<SupplierPurchase>>(withQuery("/finance/supplier-purchases/", { page_size: 50, ...q }));
export const useSupplierPayments = (q: Q = {}) =>
  useApi<Paginated<SupplierPayment>>(withQuery("/finance/supplier-payments/", { page_size: 50, ...q }));
export const useSalesmanEntries = (q: Q = {}) =>
  useApi<Paginated<SalesmanEntry>>(withQuery("/finance/salesman-entries/", { page_size: 50, ...q }));
export const useLoans = (q: Q = {}) => useApi<Paginated<Loan>>(withQuery("/finance/lending/", { page_size: 50, ...q }));

// Reports & predictions
export const useMasterReport = () => useApi<MasterReport>("/reports/master/");
export const useSalesAnalytics = (q: Q = {}) => useApi<SalesAnalytics>(withQuery("/reports/sales/", q));
export const useProductProfitability = (q: Q = {}) =>
  useApi<ProductProfitability>(withQuery("/reports/product-profitability/", q));
export const useForecast = (months = 6) => useApi<Forecast>(`/predictions/forecast/?months=${months}`);
export const useTrustScores = () => useApi<TrustScore[]>("/predictions/trust/");
export const useInsights = () => useApi<Paginated<MarketInsight>>("/predictions/market/?page_size=100");
