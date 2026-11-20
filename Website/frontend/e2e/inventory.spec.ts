import { expect, test } from "./fixtures";

type Variant = { id: string; sku: string; product: string; stock_pk: number };

test("stock adjustment on a product page updates Pakistan stock and the movement log", async ({ page, api, problems }) => {
  const variant = await api.first<Variant>("/inventory/variants/");
  await page.goto(`/dashboard/inventory/product/${variant.product}`);
  await page.getByRole("row", { name: new RegExp(variant.sku) }).getByRole("button", { name: "Adjust" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(variant.sku);
  await dialog.getByLabel("Reason").selectOption("PURCHASE");
  await dialog.getByLabel("Location").selectOption("PK");
  await dialog.getByLabel("Dozens").fill("3");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  const after = await api.get<Variant>(`/inventory/variants/${variant.id}/`);
  expect(after.stock_pk).toBe(variant.stock_pk + 3);
  const moves = await api.get<{ results: { quantity: number; location: string }[] }>(`/inventory/movements/?variant=${variant.id}`);
  expect(moves.results.some((m) => m.quantity === 3 && m.location === "PK")).toBe(true);
  expect(problems).toEqual([]);
});

test("a correction without a written reason cannot be saved", async ({ page, api, problems }) => {
  const variant = await api.first<Variant>("/inventory/variants/");
  await page.goto(`/dashboard/inventory/product/${variant.product}`);
  await page.getByRole("row", { name: new RegExp(variant.sku) }).getByRole("button", { name: "Adjust" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason").first().selectOption("ADJUSTMENT");
  await dialog.getByLabel(/Change in dozens/).fill("-1");
  await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(problems).toEqual([]);
});
