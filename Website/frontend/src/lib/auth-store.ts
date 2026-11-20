import { create } from "zustand";

import api, { errorMessage, tokens } from "@/lib/api";
import type { LoginResponse, User } from "@/lib/api-contracts";

const MANAGEMENT_ROLES = new Set(["OWNER", "ADMIN"]);

interface AuthState {
  user: User | null;
  status: "idle" | "loading" | "authenticated" | "anonymous";
  error: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  loadUser: () => Promise<void>;
  setUser: (user: User) => void;
  clearError: () => void;
}

export const isManagement = (user: User | null) => !!user && MANAGEMENT_ROLES.has(user.role);

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: "idle",
  error: null,

  login: async (email, password) => {
    set({ status: "loading", error: null });
    try {
      const { data } = await api.post<LoginResponse>("/auth/login/", { email: email.trim(), password });
      tokens.set(data.access, data.refresh);
      set({ user: data.user, status: "authenticated" });
      return true;
    } catch (error) {
      set({ status: "anonymous", error: errorMessage(error, "Invalid email or password.") });
      return false;
    }
  },

  logout: async () => {
    const refresh = tokens.refresh;
    try {
      if (refresh) await api.post("/auth/logout/", { refresh });
    } catch {
      // The local session is cleared regardless; the token simply expires.
    }
    tokens.clear();
    set({ user: null, status: "anonymous", error: null });
  },

  loadUser: async () => {
    if (get().status === "loading") return;
    if (!tokens.access && !tokens.refresh) {
      set({ status: "anonymous" });
      return;
    }
    set({ status: "loading" });
    try {
      const { data } = await api.get<User>("/auth/profile/");
      set({ user: data, status: "authenticated" });
    } catch {
      tokens.clear();
      set({ user: null, status: "anonymous" });
    }
  },

  setUser: (user) => set({ user }),
  clearError: () => set({ error: null }),
}));
