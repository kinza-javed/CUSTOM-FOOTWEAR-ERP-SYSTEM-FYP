import { expect, test } from "@playwright/test";

import { apiGet, apiToken, signedIn, watch } from "./helpers";

test("every tab and the directory, contact, product and finance screens load", async ({ page, request }) => {
  const problems = watch(page);
  const token = await apiToken(request);
  const buyer = (await apiGet<{ results: { full_name: string }[] }>(request, token, "/records/contacts/?type=BUYER")).results[0];
  const product = (await apiGet<{ results: { name: string }[] }>(request, token, "/inventory/products/")).results[0];

  await signedIn(page);
  await expect(page.getByText(/Welcome|Today|Receivable/i).filter({ visible: true }).first()).toBeVisible();
  for (const tab of ["Production", "Inventory", "Sales", "More"]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
  }

  await page.getByText("Directory & ledgers").filter({ visible: true }).click();
  await page.getByText(buyer.full_name, { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText(/Balance|Statement/i).filter({ visible: true }).first()).toBeVisible();

  await page.goto("/");
  await page.getByRole("tab", { name: "Inventory" }).click();
  await page.getByText(product.name, { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText(/Pakistan|KSA|Transit/).filter({ visible: true }).first()).toBeVisible();

  await page.goto("/");
  await page.getByRole("tab", { name: "More" }).click();
  await page.getByText("Profit & loss").filter({ visible: true }).first().click();
  await expect(page.getByText(/Revenue/).filter({ visible: true }).first()).toBeVisible();
  expect(problems).toEqual([]);
});
