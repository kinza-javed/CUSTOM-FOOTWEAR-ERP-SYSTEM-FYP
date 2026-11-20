import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for the mobile app, run against its web export at a phone
 * viewport (Pixel 7). Requirements (see docs/TESTING.md):
 *   - the Django API running with demo data (E2E_API_URL, default http://localhost:8000/api/v1)
 *   - `EXPO_PUBLIC_API_URL=<api> npm run build:web` done once
 *   - E2E_EMAIL / E2E_PASSWORD of an OWNER or ADMIN account
 * The static server is started automatically.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["junit", { outputFile: "test-results/e2e-junit.xml" }], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    ...devices["Pixel 7"],
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:8081",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: "node scripts/serve-web.mjs",
    url: "http://127.0.0.1:8081",
    reuseExistingServer: !process.env.CI,
  },
});
