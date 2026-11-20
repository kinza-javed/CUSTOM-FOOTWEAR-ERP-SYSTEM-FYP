/**
 * API server address.
 *
 * Default comes from EXPO_PUBLIC_API_URL (see .env.example). The user can
 * change it on the sign-in screen, e.g. to http://192.168.1.20:8000/api/v1
 * when testing against a laptop on the same Wi-Fi.
 */
import { deleteItem, getItem, setItem } from "./storage";

const KEY = "erp_api_url";
export const DEFAULT_API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://10.0.2.2:8000/api/v1").replace(/\/+$/, "");

let current = DEFAULT_API_URL;

export const getApiUrl = () => current;

export async function loadApiUrl() {
  current = (await getItem(KEY)) || DEFAULT_API_URL;
  return current;
}

/** Validate and normalise a user-entered address. Returns an error message or null. */
export function validateApiUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "Use an http:// or https:// address.";
    if (!url.pathname.replace(/\/+$/, "").endsWith("/api/v1")) return "The address must end with /api/v1.";
    return null;
  } catch {
    return "Enter a full address such as https://erp.example.com/api/v1.";
  }
}

export async function saveApiUrl(value: string) {
  const normalised = value.trim().replace(/\/+$/, "");
  if (normalised === DEFAULT_API_URL) await deleteItem(KEY);
  else await setItem(KEY, normalised);
  current = normalised;
}
