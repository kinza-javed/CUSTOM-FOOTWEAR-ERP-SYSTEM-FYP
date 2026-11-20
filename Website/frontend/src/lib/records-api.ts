import api from "@/lib/api";
import type { Contact, ContactInput, Payment, PaymentMethod } from "@/lib/api-contracts";

export const RecordsAPI = {
  createContact: async (data: ContactInput) => (await api.post<Contact>("/records/contacts/", data)).data,
  updateContact: async (id: string, data: ContactInput) => (await api.patch<Contact>(`/records/contacts/${id}/`, data)).data,
  archiveContact: async (id: string) => api.delete(`/records/contacts/${id}/`),
  receiveBuyerPayment: async (id: string, data: { amount: number; payment_date?: string; payment_method?: PaymentMethod; reference_number?: string; notes?: string }) =>
    (await api.post<Payment[]>(`/records/contacts/${id}/receive-payment/`, data)).data,
};
