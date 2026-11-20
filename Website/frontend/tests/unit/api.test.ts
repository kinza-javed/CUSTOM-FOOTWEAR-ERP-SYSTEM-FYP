import axios, { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import api, { errorMessage, tokens } from "@/lib/api";

function axiosError(status?: number, data?: unknown) {
  const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
  const response = status ? { status, data, statusText: "", headers: {}, config } : undefined;
  return new AxiosError("Request failed", "ERR", config, {}, response as never);
}

describe("errorMessage", () => {
  it("prefers the API detail message", () => {
    expect(errorMessage(axiosError(400, { detail: "Credit limit exceeded." }))).toBe("Credit limit exceeded.");
  });
  it("explains network failures", () => {
    expect(errorMessage(axiosError())).toBe("Cannot reach the server. Check your connection.");
  });
  it("maps 403 and 404 without a detail", () => {
    expect(errorMessage(axiosError(403, {}))).toBe("You do not have permission to do this.");
    expect(errorMessage(axiosError(404, {}))).toBe("The record was not found.");
  });
  it("falls back for unknown values", () => {
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage(42, "fallback")).toBe("fallback");
  });
});

describe("token storage", () => {
  beforeEach(() => window.localStorage.clear());

  it("stores and clears both tokens under namespaced keys", () => {
    tokens.set("a1", "r1");
    expect(window.localStorage.getItem("erp_access_token")).toBe("a1");
    expect(tokens.refresh).toBe("r1");
    tokens.set("a2");
    expect(tokens.access).toBe("a2");
    expect(tokens.refresh).toBe("r1");
    tokens.clear();
    expect(tokens.access).toBeNull();
    expect(tokens.refresh).toBeNull();
  });
});

describe("request interceptors", () => {
  const originalAdapter = api.defaults.adapter;
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    vi.restoreAllMocks();
  });

  it("sends the access token as a Bearer header", async () => {
    tokens.set("token-123", "refresh-1");
    let seen: string | undefined;
    api.defaults.adapter = (async (config) => {
      seen = String(config.headers.Authorization);
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    }) as AxiosAdapter;
    await api.get("/auth/profile/");
    expect(seen).toBe("Bearer token-123");
  });

  it("refreshes once for concurrent 401s and retries with the new token", async () => {
    tokens.set("expired", "refresh-1");
    const post = vi.spyOn(axios, "post").mockResolvedValue({ data: { access: "fresh", refresh: "refresh-2" } });
    api.defaults.adapter = (async (config) => {
      if (config.headers.Authorization === "Bearer fresh") return { data: { ok: true }, status: 200, statusText: "OK", headers: {}, config };
      throw new AxiosError("unauthorised", "ERR", config, {}, { status: 401, data: {}, statusText: "", headers: {}, config } as never);
    }) as AxiosAdapter;

    const results = await Promise.all([api.get("/a/"), api.get("/b/"), api.get("/c/")]);
    expect(results.every((r) => r.data.ok)).toBe(true);
    expect(post).toHaveBeenCalledTimes(1);
    expect(tokens.access).toBe("fresh");
    expect(tokens.refresh).toBe("refresh-2");
  });

  it("does not try to refresh when the login call itself fails", async () => {
    const post = vi.spyOn(axios, "post");
    api.defaults.adapter = (async (config) => {
      throw new AxiosError("bad", "ERR", config, {}, { status: 401, data: { detail: "No active account" }, statusText: "", headers: {}, config } as never);
    }) as AxiosAdapter;
    await expect(api.post("/auth/login/", {})).rejects.toBeInstanceOf(AxiosError);
    expect(post).not.toHaveBeenCalled();
  });
});
