/**
 * Axios client for the Django API.
 *
 * - Attaches the JWT access token to every request.
 * - On a 401, refreshes the access token once (shared by concurrent requests)
 *   and retries; if the refresh fails the session is cleared and the user is
 *   sent to the sign-in page.
 */
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

const ACCESS_KEY = "erp_access_token";
const REFRESH_KEY = "erp_refresh_token";

export const tokens = {
  get access() {
    return typeof window === "undefined" ? null : window.localStorage.getItem(ACCESS_KEY);
  },
  get refresh() {
    return typeof window === "undefined" ? null : window.localStorage.getItem(REFRESH_KEY);
  },
  set(access: string, refresh?: string) {
    window.localStorage.setItem(ACCESS_KEY, access);
    if (refresh) window.localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    window.localStorage.removeItem(ACCESS_KEY);
    window.localStorage.removeItem(REFRESH_KEY);
  },
};

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const access = tokens.access;
  if (access) config.headers.Authorization = `Bearer ${access}`;
  return config;
});

let refreshing: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const refresh = tokens.refresh;
  if (!refresh) throw new Error("No refresh token");
  const { data } = await axios.post(`${API_BASE_URL}/auth/refresh/`, { refresh });
  tokens.set(data.access, data.refresh);
  return data.access as string;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const isAuthCall = original?.url?.includes("/auth/login/") || original?.url?.includes("/auth/refresh/");
    if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      try {
        refreshing = refreshing ?? refreshAccessToken();
        const access = await refreshing;
        original.headers.Authorization = `Bearer ${access}`;
        return api(original);
      } catch {
        tokens.clear();
        if (typeof window !== "undefined" && window.location.pathname !== "/") {
          // A full reload is intentional here: it discards every cached SWR/Zustand value of the expired session.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/");
        }
      } finally {
        refreshing = null;
      }
    }
    return Promise.reject(error);
  },
);

/** Human-readable message from any API error. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return "Cannot reach the server. Check your connection.";
    const data = error.response.data as { detail?: unknown } | undefined;
    if (data && typeof data.detail === "string") return data.detail;
    if (error.response.status === 403) return "You do not have permission to do this.";
    if (error.response.status === 404) return "The record was not found.";
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export default api;
