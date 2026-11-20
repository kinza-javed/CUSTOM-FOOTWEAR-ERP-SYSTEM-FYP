import { expect, test } from "./fixtures";

const PAGES: [string, RegExp][] = [
  ["/dashboard", /Welcome back/],
  ["/dashboard/production", /Production/],
  ["/dashboard/inventory", /Inventory/],
  ["/dashboard/sales", /Sales/],
  ["/dashboard/finance", /Finance/],
  ["/dashboard/records", /Directory/],
  ["/dashboard/reports", /Reports/],
  ["/dashboard/predictions", /Predictions/],
  ["/dashboard/settings", /Settings/],
];

test.describe("every page loads without errors", () => {
  for (const [path, heading] of PAGES) {
    test(`${path} and all of its tabs`, async ({ page, problems }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
      await page.waitForLoadState("networkidle");
      const tabs = page.getByRole("tab");
      const count = await tabs.count();
      for (let i = 0; i < count; i++) {
        await tabs.nth(i).click();
        await expect(tabs.nth(i)).toHaveAttribute("aria-selected", "true");
        await page.waitForLoadState("networkidle");
      }
      await expect(page.locator("main")).not.toContainText("Something went wrong");
      expect(problems).toEqual([]);
    });
  }
});

test("the old /orders address redirects to Sales", async ({ page }) => {
  await page.goto("/dashboard/orders");
  await page.waitForURL("**/dashboard/sales");
});

test.describe("detail pages", () => {
  test("product, worker, buyer, invoice, supplier and salesman pages open", async ({ page, api, problems }) => {
    const product = await api.first("/inventory/products/");
    const worker = await api.first("/records/contacts/?type=WORKER");
    const buyer = await api.first("/records/contacts/?type=BUYER");
    const supplier = await api.first("/records/contacts/?type=SUPPLIER");
    const salesman = await api.first("/records/contacts/?type=SALESMAN");
    const order = await api.first<{ id: string; order_number: string }>("/orders/");

    const visits: [string, string][] = [
      [`/dashboard/inventory/product/${product.id}`, String(product.name)],
      [`/dashboard/production/worker/${worker.id}`, String(worker.full_name)],
      [`/dashboard/sales/buyer/${buyer.id}`, String(buyer.full_name)],
      [`/dashboard/sales/invoice/${order.id}`, order.order_number],
      [`/dashboard/records/${supplier.id}`, String(supplier.full_name)],
      [`/dashboard/records/${salesman.id}`, String(salesman.full_name)],
    ];
    for (const [path, title] of visits) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }), path).toContainText(title);
      await page.waitForLoadState("networkidle");
    }
    expect(problems).toEqual([]);
  });

  test("an unknown record shows a not-found state, not a crash", async ({ page, problems }) => {
    await page.goto("/dashboard/sales/invoice/00000000-0000-0000-0000-000000000000");
    await expect(page.locator("main")).toContainText(/not found/i);
    expect(problems).toEqual([]);
  });
});
