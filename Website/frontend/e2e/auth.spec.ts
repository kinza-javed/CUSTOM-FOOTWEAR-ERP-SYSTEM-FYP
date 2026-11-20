import { expect, test } from "@playwright/test";

import { API_URL, credentials, watchProblems } from "./fixtures";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("authentication", () => {
  test("sign-in page shows no default or demo credentials", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.locator("#email")).toHaveValue("");
    await expect(page.locator("#password")).toHaveValue("");
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/password\s*[:=]/i);
    expect(text).not.toContain(credentials().password);
  });

  test("wrong password is rejected with a message and no session", async ({ page }) => {
    const problems = watchProblems(page);
    await page.goto("/");
    await page.locator("#email").fill(credentials().email);
    await page.locator("#password").fill("definitely-not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    expect(await page.evaluate(() => localStorage.getItem("erp_access_token"))).toBeNull();
    expect(problems).toEqual([]);
  });

  test("protected pages send anonymous visitors to sign-in", async ({ page }) => {
    await page.goto("/dashboard/finance");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("owner signs in, sees the dashboard and signs out", async ({ page }) => {
    const { email, password } = credentials();
    await page.goto("/");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome back");
    const refresh = await page.evaluate(() => localStorage.getItem("erp_refresh_token"));
    expect(refresh).toBeTruthy();

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("erp_access_token"))).toBeNull();

    // The refresh token was blacklisted on sign-out and can no longer mint access tokens.
    const res = await page.request.post(`${API_URL}/auth/refresh/`, { data: { refresh } });
    expect(res.status()).toBe(401);
  });
});

test("security headers are sent on every page", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("same-origin");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("the API refuses requests without a token", async ({ request }) => {
  for (const path of ["/orders/", "/records/contacts/", "/finance/expenses/", "/core/company/"]) {
    const res = await request.get(`${API_URL}${path}`);
    expect(res.status(), path).toBe(401);
  }
});
