import { expect, test } from "./fixtures";

test("company exchange rate is saved and read back from the API", async ({ page, api, problems }) => {
  await page.goto("/dashboard/settings");
  const rate = page.getByLabel("Exchange rate");
  await rate.fill("74.5");
  await page.getByRole("button", { name: "Save all" }).click();
  await page.reload();
  await expect(page.getByLabel("Exchange rate")).toHaveValue("74.5");
  const company = await api.get<{ sar_to_pkr_rate: number }>("/core/company/");
  expect(company.sar_to_pkr_rate).toBe(74.5);
  expect(problems).toEqual([]);
});

test("an expense can be added and appears in Finance", async ({ page, problems }) => {
  const description = `E2E electricity ${Date.now()}`;
  await page.goto("/dashboard/finance");
  await page.getByRole("tab", { name: "Other expenses" }).click();
  await page.getByRole("button", { name: "New expense" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(description);
  await dialog.getByLabel("Amount").fill("1234");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("main")).toContainText(description);
  expect(problems).toEqual([]);
});
