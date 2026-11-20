import api from "@/lib/api";
import type { Company, Paginated, User } from "@/lib/api-contracts";

export const CoreAPI = {
  updateCompany: async (data: Partial<Company>) => (await api.patch<Company>("/core/company/", data)).data,
  updateProfile: async (data: Partial<User>) => (await api.patch<User>("/auth/profile/", data)).data,
  changePassword: async (old_password: string, new_password: string) =>
    (await api.post<{ detail: string }>("/auth/change-password/", { old_password, new_password })).data,
  createUser: async (data: Partial<User> & { password: string; confirm_password: string }) =>
    (await api.post<User>("/auth/users/", data)).data,
  updateUser: async (id: string, data: Partial<User>) => (await api.patch<User>(`/auth/users/${id}/`, data)).data,
  deactivateUser: async (id: string) => api.delete(`/auth/users/${id}/`),
  listUsers: async () => (await api.get<Paginated<User>>("/auth/users/", { params: { page_size: 200 } })).data,
};
