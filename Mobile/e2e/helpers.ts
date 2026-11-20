import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const API_URL = (process.env.E2E_API_URL ?? "http://localhost:8000/api/v1").replace(/\/+$/, "");

export function credentials() {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!email || !password) throw new Error("Set E2E_EMAIL and E2E_PASSWORD (see docs/TESTING.md).");
  return { email, password };
}

/** Collects uncaught errors and failed API calls (>= 500) for a clean-run assertion. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`); });
  return problems;
}

export async function signIn(page: Page, email = credentials().email, password = credentials().password) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signedIn(page: Page) {
  await signIn(page);
  await expect(page.getByRole("tab", { name: "Production" })).toBeVisible();
}

/** Opens a searchable picker and chooses the option whose text contains `text`. */
export async function pick(page: Page, label: string, text: string) {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByLabel(`Search ${label.toLowerCase()}`).fill(text);
  await page.getByText(text, { exact: false }).filter({ visible: true }).last().click();
  await expect(page.getByLabel(`Search ${label.toLowerCase()}`)).toBeHidden();
}

let cachedToken: string | null = null;

/** One API sign-in per test worker: the server rate-limits logins, as it should. */
export async function apiToken(request: APIRequestContext) {
  if (!cachedToken) {
    const res = await request.post(`${API_URL}/auth/login/`, { data: credentials() });
    expect(res.ok(), await res.text()).toBeTruthy();
    cachedToken = (await res.json()).access as string;
  }
  return cachedToken;
}

export async function apiGet<T>(request: APIRequestContext, token: string, path: string): Promise<T> {
  const res = await request.get(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok(), `${path} ${res.status()}`).toBeTruthy();
  return res.json();
}
