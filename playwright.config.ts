import { defineConfig } from "@playwright/test";

// Every test runs at both sizes and leaves a full-page screenshot in test-results/.
export default defineConfig({
  testDir: "tests/browser",
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.TEST_BASE_URL,
    screenshot: { mode: "on", fullPage: true },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
});
