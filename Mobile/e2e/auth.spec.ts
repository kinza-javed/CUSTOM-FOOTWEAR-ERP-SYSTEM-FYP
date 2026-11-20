import { expect, test } from "@playwright/test";

import { signIn, signedIn, watch } from "./helpers";

test("sign-in screen has empty fields and no demo credentials", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Email")).toHaveValue("");
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeDisabled();
});

test("a wrong password shows the server message and stays on sign-in", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, undefined, "wrong-password-123");
  await expect(page.getByText(/Invalid email or password|credentials/i)).toBeVisible();
  await expect(page.getByRole("tab", { name: "Production" })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("an invalid server address is rejected before any request", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Change", { exact: true }).click();
  await page.getByLabel("Server address").fill("ftp://example.com");
  await expect(page.getByText(/http:\/\/ or https:\/\//)).toBeVisible();
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByLabel("Password").fill("anything");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeDisabled();
});

test("the owner signs in and signs out; tokens are not kept in localStorage", async ({ page }) => {
  const problems = watch(page);
  await signedIn(page);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("erp_")))).toEqual([]);
  await page.getByRole("tab", { name: "More" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("erp_access"))).toBeNull();
  expect(problems).toEqual([]);
});
