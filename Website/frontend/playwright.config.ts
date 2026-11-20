import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for the web app. They run against a live stack:
 *   - Django API on E2E_API_URL (default http://localhost:8000/api/v1)
 *   - this app on E2E_BASE_URL (default http://localhost:3000)
 * and sign in with E2E_EMAIL / E2E_PASSWORD (an OWNER or ADMIN account in a
 * database loaded with `manage.py seed_demo`). See docs/TESTING.md.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["junit", { outputFile: "test-results/e2e-junit.xml" }], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 960 }, storageState: "test-results/.auth/owner.json" },
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
    },
  ],
});
