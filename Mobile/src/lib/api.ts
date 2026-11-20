/**
 * Minimal fetch client for the Django API with JWT refresh.
 * Errors are thrown as ApiError with a human-readable message from the API.
 */
import { getApiUrl } from "./config";
import { deleteItem, getItem, setItem } from "./storage";

const ACCESS = "erp_access";
const REFRESH = "erp_refresh";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

let onSessionExpired: (() => void) | null = null;
export const setSessionExpiredHandler = (fn: () => void) => { onSessionExpired = fn; };

export const tokenStore = {
  access: () => getItem(ACCESS),
  refresh: () => getItem(REFRESH),
  async save(access: string, refresh?: string) {
    await setItem(ACCESS, access);
    if (refresh) await setItem(REFRESH, refresh);
  },
  async clear() {
    await deleteItem(ACCESS);
    await deleteItem(REFRESH);
  },
};

async function raw(path: string, init: RequestInit = {}, token?: string | null): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    return await fetch(`${getApiUrl()}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    throw new ApiError(aborted ? "The server took too long to respond." : "Cannot reach the server. Check the address and your connection.", 0);
  } finally {
    clearTimeout(timer);
  }
}

let refreshing: Promise<string | null> | null = null;

async function refreshAccess(): Promise<string | null> {
  const refresh = await tokenStore.refresh();
  if (!refresh) return null;
  const res = await raw("/auth/refresh/", { method: "POST", body: JSON.stringify({ refresh }) });
  if (!res.ok) return null;
  const data = await res.json();
  await tokenStore.save(data.access, data.refresh);
  return data.access as string;
}

async function message(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.detail === "string") return data.detail;
  } catch {
    // non-JSON body
  }
  if (res.status === 403) return "You do not have permission to do this.";
  if (res.status === 404) return "Not found.";
  return `Request failed (${res.status}).`;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await raw(path, init, await tokenStore.access());
  if (res.status === 401 && !path.startsWith("/auth/login")) {
    refreshing = refreshing ?? refreshAccess();
    const access = await refreshing.finally(() => { refreshing = null; });
    if (!access) {
      await tokenStore.clear();
      onSessionExpired?.();
      throw new ApiError("Your session has expired. Please sign in again.", 401);
    }
    res = await raw(path, init, access);
  }
  if (!res.ok) throw new ApiError(await message(res), res.status);
  if (res.status === 204 || res.status === 205) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T,>(path: string) => request<T>(path),
  post: <T,>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) }),
};

export const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export function query(path: string, params: Record<string, string | number | boolean | undefined | null> = {}) {
  const q = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&");
  return q ? `${path}?${q}` : path;
}
