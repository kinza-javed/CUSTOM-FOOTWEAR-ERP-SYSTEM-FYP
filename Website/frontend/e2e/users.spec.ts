import { expect, test } from "./fixtures";

test("a non-management account is shown a no-access screen and cannot read business data", async ({ page, api, browser, problems }) => {
  const email = `e2e.worker.${Date.now()}@example.com`;
  const password = "Worker-Pass-2026!x";

  // The owner creates a WORKER login from Settings → Users.
  await page.goto("/dashboard/settings");
  await page.getByRole("tab", { name: /Users/ }).click();
  await page.getByRole("button", { name: "New user" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First name").fill("Floor");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Role").selectOption("WORKER");
  await dialog.getByLabel("Password", { exact: true }).fill(password);
  await dialog.getByLabel("Confirm password").fill(password);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("main")).toContainText(email);

  // That worker signs in from a fresh browser.
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const workerPage = await context.newPage();
  await workerPage.goto("/");
  await workerPage.locator("#email").fill(email);
  await workerPage.locator("#password").fill(password);
  await workerPage.getByRole("button", { name: "Sign in" }).click();
  await expect(workerPage.getByRole("heading", { name: "No access to the ERP dashboard" })).toBeVisible();

  const token = await workerPage.evaluate(() => localStorage.getItem("erp_access_token"));
  const res = await workerPage.request.get(`${process.env.E2E_API_URL ?? "http://localhost:8000/api/v1"}/orders/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.status()).toBe(403);
  await context.close();

  // Clean up: deactivate the account again.
  const users = await api.get<{ results: { id: string; email: string }[] }>("/auth/users/?page_size=200");
  const created = users.results.find((u) => u.email === email)!;
  await page.getByRole("row", { name: new RegExp(email) }).getByRole("button", { name: "Deactivate" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Deactivate/ }).click();
  await expect.poll(async () => (await api.get<{ is_active: boolean }>(`/auth/users/${created.id}/`)).is_active).toBe(false);
  expect(problems).toEqual([]);
});
