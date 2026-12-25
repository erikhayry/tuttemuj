import { defineConfig } from "@playwright/test";

// Playwright Test runs the data pipeline's end-to-end tests too, without a browser
// (docs/testing.md). `pnpm test` runs them. The crawl waits between requests, hence the timeout.
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  timeout: 60_000,
  reporter: [["list"]],
});
