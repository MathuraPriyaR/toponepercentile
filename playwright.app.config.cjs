// Tests for student accounts and the Test Series (needs the Cloudflare local server).
//   npm run test:app
const { defineConfig, devices } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "tests/app",
  timeout: 45_000,
  workers: 1, // one shared local database
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: { baseURL: "http://localhost:8789", trace: "retain-on-failure", ...devices["Desktop Chrome"], channel: process.env.CI ? undefined : "chrome" },
  webServer: {
    command: "node scripts/test-server.mjs",
    url: "http://localhost:8789/",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
