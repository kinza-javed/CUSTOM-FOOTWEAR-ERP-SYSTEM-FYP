import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { ApiError, api, setSessionExpiredHandler, tokenStore } from "./api";
import { loadApiUrl } from "./config";
import type { User } from "./types";

interface AuthValue {
  user: User | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);
const MANAGEMENT = new Set(["OWNER", "ADMIN"]);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    (async () => {
      await loadApiUrl();
      if (await tokenStore.access()) {
        try {
          const profile = await api.get<User>("/auth/profile/");
          if (MANAGEMENT.has(profile.role)) setUser(profile);
          else await tokenStore.clear();
        } catch {
          await tokenStore.clear();
        }
      }
      setReady(true);
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const data = await api.post<{ access: string; refresh: string; user: User }>("/auth/login/", { email: email.trim(), password });
    if (!MANAGEMENT.has(data.user.role)) {
      throw new ApiError("Only the business owner or an administrator can use this app.", 403);
    }
    await tokenStore.save(data.access, data.refresh);
    setUser(data.user);
  }, []);

  const signOut = useCallback(async () => {
    const refresh = await tokenStore.refresh();
    try {
      if (refresh) await api.post("/auth/logout/", { refresh });
    } catch {
      // the local session is cleared either way
    }
    await tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, ready, signIn, signOut }), [user, ready, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
