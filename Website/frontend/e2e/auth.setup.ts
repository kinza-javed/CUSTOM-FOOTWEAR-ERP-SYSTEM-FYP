import { expect, test as setup } from "@playwright/test";

import { credentials } from "./fixtures";

setup("sign in as the owner and save the session", async ({ page }) => {
  const { email, password } = credentials();
  await page.goto("/");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.context().storageState({ path: "test-results/.auth/owner.json" });
});
