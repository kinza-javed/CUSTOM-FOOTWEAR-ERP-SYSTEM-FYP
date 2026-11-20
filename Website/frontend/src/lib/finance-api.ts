import api from "@/lib/api";
import type { Expense, Loan, SalesmanEntry, SupplierPayment, SupplierPurchase } from "@/lib/api-contracts";

export const FinanceAPI = {
  createExpense: async (data: Partial<Expense>) => (await api.post<Expense>("/finance/expenses/", data)).data,
  updateExpense: async (id: string, data: Partial<Expense>) => (await api.patch<Expense>(`/finance/expenses/${id}/`, data)).data,
  deleteExpense: async (id: string) => api.delete(`/finance/expenses/${id}/`),
  createPurchase: async (data: Partial<SupplierPurchase>) =>
    (await api.post<SupplierPurchase>("/finance/supplier-purchases/", data)).data,
  voidPurchase: async (id: string, reason: string) => api.post(`/finance/supplier-purchases/${id}/void/`, { reason }),
  createSupplierPayment: async (data: Partial<SupplierPayment>) =>
    (await api.post<SupplierPayment>("/finance/supplier-payments/", data)).data,
  voidSupplierPayment: async (id: string, reason: string) => api.post(`/finance/supplier-payments/${id}/void/`, { reason }),
  createSalesmanEntry: async (data: Partial<SalesmanEntry>) =>
    (await api.post<SalesmanEntry>("/finance/salesman-entries/", data)).data,
  voidSalesmanEntry: async (id: string, reason: string) => api.post(`/finance/salesman-entries/${id}/void/`, { reason }),
  createLoan: async (data: Partial<Loan>) => (await api.post<Loan>("/finance/lending/", data)).data,
  repayLoan: async (id: string, amount: number, notes = "") => (await api.post<Loan>(`/finance/lending/${id}/repay/`, { amount, notes })).data,
  writeOffLoan: async (id: string, reason: string) => (await api.post<Loan>(`/finance/lending/${id}/write-off/`, { reason })).data,
};
