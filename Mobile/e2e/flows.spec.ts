import { expect, test } from "@playwright/test";

import { apiGet, apiToken, pick, signedIn, watch } from "./helpers";

type Worker = { id: string; full_name: string; ledger: { balance: number } };
type Variant = { id: string; sku: string; stock_pk: number; stock_transit: number; stock_ksa: number };

test("log production for a worker from the phone", async ({ page, request }) => {
  const problems = watch(page);
  const token = await apiToken(request);
  const worker = (await apiGet<{ results: Worker[] }>(request, token, "/records/contacts/?type=WORKER")).results[0];
  const variant = (await apiGet<{ results: Variant[] }>(request, token, "/inventory/variants/")).results[0];
  const before = worker.ledger.balance;

  await signedIn(page);
  await page.getByRole("tab", { name: "Production" }).click();
  await page.getByRole("button", { name: "Log production" }).click();
  await pick(page, "Worker", worker.full_name);
  await pick(page, "Operation", "Upper Stitching");
  await pick(page, "Product variant", variant.sku);
  await page.getByLabel("Quantity (dozens)").fill("2");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`${worker.full_name} · Upper Stitching`).filter({ visible: true }).first()).toBeVisible();

  const after = await apiGet<Worker>(request, token, `/records/contacts/${worker.id}/`);
  expect(after.ledger.balance).toBeGreaterThan(before);
  expect(problems).toEqual([]);
});

test("create a Smart Skip invoice and record a payment from the phone", async ({ page, request }) => {
  const problems = watch(page);
  const token = await apiToken(request);
  const buyer = (await apiGet<{ results: { id: string; full_name: string }[] }>(request, token, "/records/contacts/?type=BUYER")).results[0];
  const variants = await apiGet<{ results: Variant[] }>(request, token, "/inventory/variants/?page_size=200");
  const variant = variants.results.find((v) => v.stock_transit >= 1 || v.stock_pk >= 1)!;
  const qty = variant.stock_ksa + 1;

  await signedIn(page);
  await page.getByRole("tab", { name: "Sales" }).click();
  await page.getByRole("button", { name: "New invoice" }).click();
  await pick(page, "Buyer", buyer.full_name);
  await pick(page, "Product variant", variant.sku);
  await page.getByLabel("Dozens").fill(String(qty));
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page.getByText("Smart Skip").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Balance due").filter({ visible: true })).toBeVisible();

  await page.getByLabel(/Amount \(SAR\)/).fill("1");
  await page.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByText(/SAR 1\.00/).filter({ visible: true }).first()).toBeVisible();
  expect(problems).toEqual([]);
});
