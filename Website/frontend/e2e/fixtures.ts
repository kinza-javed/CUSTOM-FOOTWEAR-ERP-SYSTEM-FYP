import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";

export const API_URL = (process.env.E2E_API_URL ?? "http://localhost:8000/api/v1").replace(/\/+$/, "");

export function credentials() {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!email || !password) throw new Error("Set E2E_EMAIL and E2E_PASSWORD to an OWNER/ADMIN account (see docs/TESTING.md).");
  return { email, password };
}

/** Thin authenticated client for arranging data and checking results through the API. */
export class Api {
  constructor(private request: APIRequestContext, private token: string) {}

  /** One API sign-in per test worker: the server rate-limits logins, as it should. */
  private static token: string | null = null;

  static async login(request: APIRequestContext) {
    if (!Api.token) {
      const res = await request.post(`${API_URL}/auth/login/`, { data: credentials() });
      expect(res.ok(), await res.text()).toBeTruthy();
      Api.token = (await res.json()).access as string;
    }
    return new Api(request, Api.token);
  }

  private headers() {
    return { Authorization: `Bearer ${this.token}` };
  }

  async get<T = Record<string, unknown>>(path: string): Promise<T> {
    const res = await this.request.get(`${API_URL}${path}`, { headers: this.headers() });
    expect(res.ok(), `GET ${path}: ${res.status()}`).toBeTruthy();
    return res.json();
  }

  async post<T = Record<string, unknown>>(path: string, data: unknown): Promise<T> {
    const res = await this.request.post(`${API_URL}${path}`, { headers: this.headers(), data });
    expect(res.ok(), `POST ${path}: ${res.status()} ${await res.text()}`).toBeTruthy();
    return res.json();
  }

  async first<T = { id: string; [k: string]: unknown }>(path: string): Promise<T> {
    const data = await this.get<{ results: T[] }>(path);
    expect(data.results.length, `no rows at ${path}`).toBeGreaterThan(0);
    return data.results[0];
  }
}

/** Records uncaught page errors and 5xx API responses so every test can assert a clean run. */
export function watchProblems(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("response", (r) => {
    if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.request().method()} ${r.url()}`);
  });
  return problems;
}

export const unique = (prefix: string) => `${prefix} ${Date.now().toString(36).toUpperCase()}`;

export const test = base.extend<{ api: Api; problems: string[] }>({
  api: async ({ request }, provide) => provide(await Api.login(request)),
  problems: async ({ page }, provide) => {
    const problems = watchProblems(page);
    await provide(problems);
    expect(problems, "page errors or server errors during the test").toEqual([]);
  },
});

export { expect };
