import * as SecureStore from "expo-secure-store";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WHEN_UNLOCKED_THIS_DEVICE_ONLY",
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
    deleteItemAsync: jest.fn(async (k: string) => { store.delete(k); }),
  };
});

import { DEFAULT_API_URL, getApiUrl, loadApiUrl, saveApiUrl, validateApiUrl } from "@/lib/config";
import { getItem, setItem } from "@/lib/storage";

describe("secure storage", () => {
  it("writes to the keychain with device-only, unlocked-only access", async () => {
    await setItem("k", "v");
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("k", "v", { keychainAccessible: "WHEN_UNLOCKED_THIS_DEVICE_ONLY" });
    expect(await getItem("k")).toBe("v");
  });
});

describe("server address", () => {
  it("has a default that ends with /api/v1 and no trailing slash", () => {
    expect(DEFAULT_API_URL).toMatch(/\/api\/v1$/);
  });

  it.each([
    "https://erp.example.com/api/v1",
    "http://192.168.1.20:8000/api/v1/",
  ])("accepts %p", (url) => expect(validateApiUrl(url)).toBeNull());

  it.each([
    ["ftp://erp.example.com/api/v1", /http/],
    ["javascript:alert(1)", /http/],
    ["https://erp.example.com/", /\/api\/v1/],
    ["erp.example.com/api/v1", /full address/],
  ])("rejects %p", (url, message) => expect(validateApiUrl(url)).toMatch(message));

  it("saves a custom address, and forgets it when reset to the default", async () => {
    await saveApiUrl("https://erp.example.com/api/v1/");
    expect(getApiUrl()).toBe("https://erp.example.com/api/v1");
    expect(await loadApiUrl()).toBe("https://erp.example.com/api/v1");

    await saveApiUrl(DEFAULT_API_URL);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("erp_api_url");
    expect(await loadApiUrl()).toBe(DEFAULT_API_URL);
  });
});
