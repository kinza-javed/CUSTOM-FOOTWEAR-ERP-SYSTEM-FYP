import { act, render, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
    deleteItemAsync: jest.fn(async (k: string) => { store.delete(k); }),
  };
});

import { tokenStore } from "@/lib/api";
import { AuthProvider, useAuth } from "@/lib/auth";

const json = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body }) as Response;
const fetchMock = jest.fn();
let auth: ReturnType<typeof useAuth>;

function Probe() {
  auth = useAuth();
  return <Text>{auth.ready ? (auth.user ? `user:${auth.user.email}` : "anonymous") : "loading"}</Text>;
}

async function mount() {
  await render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText(/anonymous|user:/);
}

beforeEach(async () => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  await tokenStore.clear();
});

it("starts anonymous without stored tokens and makes no request", async () => {
  await mount();
  expect(screen.getByText("anonymous")).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("signs in an owner and keeps the tokens in secure storage", async () => {
  await mount();
  fetchMock.mockResolvedValue(json(200, { access: "A", refresh: "R", user: { email: "owner@x.pk", role: "OWNER" } }));
  await act(async () => { await auth.signIn(" owner@x.pk ", "pw"); });
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: "owner@x.pk", password: "pw" });
  expect(screen.getByText("user:owner@x.pk")).toBeTruthy();
  expect(await tokenStore.access()).toBe("A");
});

it("refuses accounts that are not owner or admin and stores nothing", async () => {
  await mount();
  fetchMock.mockResolvedValue(json(200, { access: "A", refresh: "R", user: { email: "w@x.pk", role: "WORKER" } }));
  await act(async () => { await expect(auth.signIn("w@x.pk", "pw")).rejects.toThrow(/owner or an administrator/); });
  expect(await tokenStore.access()).toBeNull();
  expect(screen.getByText("anonymous")).toBeTruthy();
});

it("restores a saved session on start-up", async () => {
  await tokenStore.save("A", "R");
  fetchMock.mockResolvedValue(json(200, { email: "admin@x.pk", role: "ADMIN" }));
  await mount();
  expect(screen.getByText("user:admin@x.pk")).toBeTruthy();
});

it("discards a saved session that belongs to a non-management role", async () => {
  await tokenStore.save("A", "R");
  fetchMock.mockResolvedValue(json(200, { email: "s@x.pk", role: "SALESMAN" }));
  await mount();
  expect(screen.getByText("anonymous")).toBeTruthy();
  expect(await tokenStore.access()).toBeNull();
});

it("revokes the refresh token on sign-out", async () => {
  await tokenStore.save("A", "R");
  fetchMock.mockResolvedValueOnce(json(200, { email: "owner@x.pk", role: "OWNER" }));
  await mount();
  fetchMock.mockResolvedValueOnce({ ok: true, status: 205, json: async () => ({}) } as Response);
  await act(async () => { await auth.signOut(); });
  const [url, init] = fetchMock.mock.calls[1];
  expect(url).toMatch(/\/auth\/logout\/$/);
  expect(JSON.parse(init.body)).toEqual({ refresh: "R" });
  await waitFor(() => expect(screen.getByText("anonymous")).toBeTruthy());
  expect(await tokenStore.refresh()).toBeNull();
});
