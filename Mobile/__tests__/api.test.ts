jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
    deleteItemAsync: jest.fn(async (k: string) => { store.delete(k); }),
  };
});

import { ApiError, api, query, setSessionExpiredHandler, tokenStore } from "@/lib/api";
import { getApiUrl } from "@/lib/config";

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

const fetchMock = jest.fn();
beforeEach(async () => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  await tokenStore.clear();
});

describe("query", () => {
  it("encodes parameters and drops empty values", () => {
    expect(query("/orders/", { search: "a&b", page: 2, status: "", x: undefined, y: null })).toBe("/orders/?search=a%26b&page=2");
    expect(query("/orders/")).toBe("/orders/");
  });
});

describe("request", () => {
  it("calls the configured server with the Bearer token", async () => {
    await tokenStore.save("A1", "R1");
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    await api.get("/orders/");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${getApiUrl()}/orders/`);
    expect(init.headers.Authorization).toBe("Bearer A1");
  });

  it("sends JSON bodies with the right content type", async () => {
    fetchMock.mockResolvedValue(json(201, { id: 1 }));
    await api.post("/orders/create/", { a: 1 });
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"a":1}');
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("refreshes an expired token once for parallel calls and retries", async () => {
    await tokenStore.save("old", "R1");
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith("/auth/refresh/")) return json(200, { access: "new", refresh: "R2" });
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === "Bearer new" ? json(200, { ok: true }) : json(401, { detail: "expired" });
    });
    const results = await Promise.all([api.get<{ ok: boolean }>("/a/"), api.get<{ ok: boolean }>("/b/")]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/auth/refresh/"))).toHaveLength(1);
    expect(await tokenStore.access()).toBe("new");
    expect(await tokenStore.refresh()).toBe("R2");
  });

  it("clears the session and notifies the app when refresh fails", async () => {
    await tokenStore.save("old", "R1");
    const expired = jest.fn();
    setSessionExpiredHandler(expired);
    fetchMock.mockResolvedValue(json(401, { detail: "Token is invalid" }));
    await expect(api.get("/orders/")).rejects.toMatchObject({ status: 401, message: expect.stringMatching(/session has expired/) });
    expect(expired).toHaveBeenCalledTimes(1);
    expect(await tokenStore.access()).toBeNull();
  });

  it("does not try to refresh after a failed login", async () => {
    fetchMock.mockResolvedValue(json(401, { detail: "No active account found with the given credentials" }));
    await expect(api.post("/auth/login/", {})).rejects.toThrow("No active account found with the given credentials");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("turns API errors into readable messages", async () => {
    fetchMock.mockResolvedValueOnce(json(400, { detail: "Credit limit exceeded." }));
    await expect(api.get("/x/")).rejects.toEqual(new ApiError("Credit limit exceeded.", 400));
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => { throw new Error("html"); } } as unknown as Response);
    await expect(api.get("/x/")).rejects.toThrow("You do not have permission to do this.");
    fetchMock.mockResolvedValueOnce(json(500, {}));
    await expect(api.get("/x/")).rejects.toThrow("Request failed (500).");
  });

  it("reports network failures and time-outs clearly", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    await expect(api.get("/x/")).rejects.toThrow(/Cannot reach the server/);
    const abort = new Error("aborted");
    abort.name = "AbortError";
    fetchMock.mockRejectedValueOnce(abort);
    await expect(api.get("/x/")).rejects.toThrow(/took too long/);
  });

  it("returns nothing for 204/205 responses", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 205, json: async () => { throw new Error("empty"); } });
    await expect(api.post("/auth/logout/", { refresh: "r" })).resolves.toBeUndefined();
  });
});
