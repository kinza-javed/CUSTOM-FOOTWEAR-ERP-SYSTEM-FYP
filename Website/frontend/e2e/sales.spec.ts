import { expect, test, unique } from "./fixtures";

type Variant = { id: string; sku: string; stock_pk: number; stock_transit: number; stock_ksa: number };
type Order = { id: string; smart_skip_applied: boolean; payment_status: string; balance_due: number;
  items: { allocations: { location: string; quantity: number }[] }[] };

test("buyer → Smart Skip invoice → full payment → settled ledger", async ({ page, api, problems }) => {
  const name = unique("E2E Buyer");

  // 1. Create the buyer in the Directory.
  await page.goto("/dashboard/records");
  await page.getByRole("button", { name: "New contact" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Full name").fill(name);
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.waitForURL("**/dashboard/records/**");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  const buyerUrl = page.url();
  const buyerId = buyerUrl.split("/").pop()!;

  // 2. Pick a variant that has goods in transit, and order more than KSA holds so Smart Skip must pull from transit.
  const variants = await api.get<{ results: Variant[] }>("/inventory/variants/?page_size=200");
  const variant = variants.results.find((v) => v.stock_transit >= 1);
  test.skip(!variant, "seed data has no stock in transit");
  const quantity = variant!.stock_ksa + 1;

  await page.goto("/dashboard/sales");
  await page.getByRole("button", { name: "New invoice" }).click();
  await dialog.getByLabel("Buyer").selectOption(buyerId);
  await dialog.getByLabel("Product variant").first().selectOption(variant!.id);
  await dialog.getByLabel("Dozens").first().fill(String(quantity));
  await expect(dialog).toContainText(/In Transit/);
  await dialog.getByRole("button", { name: "Create invoice" }).click();
  await page.waitForURL("**/dashboard/sales/invoice/**");
  await expect(page.locator("main")).toContainText("Smart Skip");

  const orderId = page.url().split("/").pop()!;
  const order = await api.get<Order>(`/orders/${orderId}/`);
  expect(order.smart_skip_applied).toBe(true);
  const allocated = order.items[0].allocations.reduce((sum, a) => sum + a.quantity, 0);
  expect(allocated).toBe(quantity);
  expect(order.items[0].allocations.some((a) => a.location === "TRANSIT")).toBe(true);
  const after = await api.get<Variant>(`/inventory/variants/${variant!.id}/`);
  expect(after.stock_ksa).toBe(0);
  expect(after.stock_transit).toBe(variant!.stock_transit - 1);

  // 3. Record a payment for the full balance.
  await page.getByRole("button", { name: "Record payment" }).click();
  await dialog.getByRole("button", { name: "Pay full balance" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("main")).toContainText(/Balance due\s*SAR 0\.00/);
  const paid = await api.get<Order>(`/orders/${orderId}/`);
  expect(paid.payment_status).toBe("PAID");
  expect(paid.balance_due).toBe(0);

  // 4. The buyer's ledger is settled.
  await page.goto(buyerUrl);
  await expect(page.locator("main")).toContainText("Settled");
  expect(problems).toEqual([]);
});

test("an invoice larger than all stock is refused", async ({ page, api, problems }) => {
  const buyer = await api.first("/records/contacts/?type=BUYER");
  const variants = await api.get<{ results: Variant[] }>("/inventory/variants/?page_size=200");
  const v = variants.results.find((x) => x.stock_pk + x.stock_transit + x.stock_ksa > 0)!;
  await page.goto("/dashboard/sales");
  await page.getByRole("button", { name: "New invoice" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Buyer").selectOption(buyer.id);
  await dialog.getByLabel("Product variant").first().selectOption(v.id);
  await dialog.getByLabel("Dozens").first().fill(String(v.stock_pk + v.stock_transit + v.stock_ksa + 1000));
  await expect(dialog).toContainText(/Short by \d+ dz/);
  await expect(dialog.getByRole("button", { name: "Create invoice" })).toBeDisabled();
  expect(problems).toEqual([]);
});
