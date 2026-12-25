import { defineConfig } from "@playwright/test";

// Playwright Test runs the loader's feature tests (docs/testing.md): each test writes a small data
// folder, runs `sync` or `embed` on it against the local test database and reads the tables back.
// No browser and no web server: the tests only use Playwright's runner.
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  // One test at a time: `sync` makes the whole database match its data folder.
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  // Each test runs a CLI command or two; the default 30 s is tight on a CI runner.
  timeout: 120_000,
});
