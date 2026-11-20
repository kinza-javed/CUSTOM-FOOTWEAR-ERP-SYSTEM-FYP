import { expect, test } from "./fixtures";

type Worker = { id: string; full_name: string; ledger: { balance: number } };

test("log production for a worker and pay them", async ({ page, api, problems }) => {
  const worker = await api.first<Worker>("/records/contacts/?type=WORKER");
  const ops = await api.get<{ id: string; name: string }[]>("/production/operations/");
  const op = ops.find((o) => o.name === "Upper Stitching") ?? ops[0];
  const variant = await api.first("/inventory/variants/");
  const before = (await api.get<Worker>(`/records/contacts/${worker.id}/`)).ledger.balance;

  await page.goto("/dashboard/production");
  await page.getByRole("button", { name: "Log production" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Worker").selectOption(worker.id);
  await dialog.getByLabel("Operation").selectOption(op.id);
  await dialog.getByLabel("Product variant").selectOption(variant.id);
  await dialog.getByLabel("Quantity (dozens)").fill("2");
  await dialog.getByLabel("Rate (PKR per dozen)").fill("400");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  const earned = (await api.get<Worker>(`/records/contacts/${worker.id}/`)).ledger.balance;
  expect(earned).toBeCloseTo(before + 800, 2);

  await page.getByRole("button", { name: "Pay worker" }).click();
  await dialog.getByLabel("Worker").selectOption(worker.id);
  await dialog.getByLabel("Amount (PKR)").fill("500");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  const paid = (await api.get<Worker>(`/records/contacts/${worker.id}/`)).ledger.balance;
  expect(paid).toBeCloseTo(earned - 500, 2);

  // The worker page shows the new entries.
  await page.goto(`/dashboard/production/worker/${worker.id}`);
  await expect(page.locator("main")).toContainText(op.name);
  expect(problems).toEqual([]);
});
