// Run all tests:        npm test
// Smoke only (fast):    npm run test:smoke
// Regression only:      npm run test:regression
const { defineConfig, devices } = require("@playwright/test");

const PORT = 8765;
// Locally, use the Google Chrome already installed; in CI, Playwright's own Chromium.
const channel = process.env.CI ? undefined : "chrome";

module.exports = defineConfig({
  testDir: "tests",
  testIgnore: ["app/**", "unit/**"], // app tests: npm run test:app; unit tests: npm run test:unit
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  webServer: {
    command: `npm run build && node tests/serve.cjs`,
    url: `http://localhost:${PORT}/`,
    env: { PORT: String(PORT) },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel }, grep: /@mobile|@smoke/ },
  ],
});
