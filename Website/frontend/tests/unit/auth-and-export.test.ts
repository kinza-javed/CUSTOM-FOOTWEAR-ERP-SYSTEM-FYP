import type { AxiosAdapter } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import api, { tokens } from "@/lib/api";
import type { User } from "@/lib/api-contracts";
import { isManagement, useAuthStore } from "@/lib/auth-store";
import { exportTable } from "@/lib/export-utils";

const user = (role: User["role"]) => ({ id: "1", email: "a@b.c", role } as User);
const originalAdapter = api.defaults.adapter;

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe("isManagement", () => {
  it("allows only owners and admins", () => {
    expect(isManagement(user("OWNER"))).toBe(true);
    expect(isManagement(user("ADMIN"))).toBe(true);
    expect(isManagement(user("STAFF" as User["role"]))).toBe(false);
    expect(isManagement(null)).toBe(false);
  });
});

describe("auth store", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.setState({ user: null, status: "idle", error: null });
  });

  it("stores tokens and the user after a successful login", async () => {
    let body: unknown;
    api.defaults.adapter = (async (config) => {
      body = JSON.parse(config.data);
      return { data: { access: "A", refresh: "R", user: user("OWNER") }, status: 200, statusText: "OK", headers: {}, config };
    }) as AxiosAdapter;
    expect(await useAuthStore.getState().login("  owner@x.pk ", "pw")).toBe(true);
    expect(body).toEqual({ email: "owner@x.pk", password: "pw" });
    expect(tokens.access).toBe("A");
    expect(useAuthStore.getState().status).toBe("authenticated");
  });

  it("reports the server message on a failed login", async () => {
    api.defaults.adapter = (async (config) => {
      const { AxiosError } = await import("axios");
      throw new AxiosError("x", "ERR", config, {}, { status: 401, data: { detail: "No active account found." }, statusText: "", headers: {}, config } as never);
    }) as AxiosAdapter;
    expect(await useAuthStore.getState().login("a@b.c", "bad")).toBe(false);
    expect(useAuthStore.getState().error).toBe("No active account found.");
    expect(tokens.access).toBeNull();
  });

  it("revokes the refresh token and clears the session on logout", async () => {
    tokens.set("A", "R");
    const calls: string[] = [];
    api.defaults.adapter = (async (config) => {
      calls.push(`${config.url} ${config.data}`);
      return { data: {}, status: 205, statusText: "", headers: {}, config };
    }) as AxiosAdapter;
    await useAuthStore.getState().logout();
    expect(calls).toEqual(['/auth/logout/ {"refresh":"R"}']);
    expect(tokens.access).toBeNull();
    expect(useAuthStore.getState().status).toBe("anonymous");
  });

  it("is anonymous without tokens and does not call the API", async () => {
    const adapter = vi.fn();
    api.defaults.adapter = adapter as unknown as AxiosAdapter;
    await useAuthStore.getState().loadUser();
    expect(adapter).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe("anonymous");
  });
});

describe("exportTable", () => {
  it("downloads through the authenticated client using the server file name", async () => {
    tokens.set("A", "R");
    let request: { url?: string; params?: unknown; responseType?: string; auth?: string } = {};
    api.defaults.adapter = (async (config) => {
      request = { url: config.url, params: config.params, responseType: config.responseType, auth: String(config.headers.Authorization) };
      return { data: new Blob(["a,b"]), status: 200, statusText: "OK", headers: { "content-disposition": 'attachment; filename="orders_2026.csv"' }, config };
    }) as AxiosAdapter;
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    let downloaded = "";
    click.mockImplementation(function (this: HTMLAnchorElement) { downloaded = this.download; });

    await exportTable("orders", "csv", { status: "PAID" });
    expect(request).toEqual({ url: "/reports/export/orders/", params: { status: "PAID", format: "csv" }, responseType: "blob", auth: "Bearer A" });
    expect(downloaded).toBe("orders_2026.csv");
  });
});
