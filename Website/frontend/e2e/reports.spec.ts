import { expect, test } from "./fixtures";

test("CSV export downloads a file through the authenticated client", async ({ page, problems }) => {
  await page.goto("/dashboard/reports");
  await page.getByRole("tab", { name: "Downloads" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV", exact: true }).first().click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
  expect(problems).toEqual([]);
});

test("PDF report downloads", async ({ page, problems }) => {
  await page.goto("/dashboard/reports");
  await page.getByRole("tab", { name: "Downloads" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF", exact: true }).first().click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.pdf$/);
  expect(problems).toEqual([]);
});
