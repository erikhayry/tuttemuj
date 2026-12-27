import { defineConfig, devices } from "@playwright/test";
import { localDbEnv } from "../api/tests/local-db.ts";

// Playwright Test runs the UI feature tests (docs/testing.md) in a phone-sized Chromium, since the
// app is a mobile PWA. It builds the app and starts two servers: the v1 API and `vite preview`,
// which serves the build and forwards `/api` to the API, so both are on one origin. The built app
// is tested because only it registers the service worker.
// Ports of their own, and no reusing of running servers: another app may be on the usual ones.
const WEB_PORT = 5273;
const API_PORT = 8788;
// `vite dev`, for the dev map test (tests/dev): the dev map exists only in dev mode.
const DEV_PORT = 5275;

export default defineConfig({
  testDir: "tests",
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    ...devices["Pixel 7"],
    // A service worker would answer requests before a test can see or change them.
    // The PWA test turns it back on.
    serviceWorkers: "block",
  },
  // Two projects: the feature tests run against the build, the dev map test against `vite dev`.
  projects: [
    { name: "build", testMatch: "ui/**/*.spec.ts" },
    {
      name: "dev",
      testMatch: "dev/**/*.spec.ts",
      use: { baseURL: `http://localhost:${DEV_PORT}` },
    },
  ],
  webServer: [
    {
      // Run node directly, not through pnpm, so that stopping it also stops the process.
      command: "node --import tsx src/v1/server.ts",
      cwd: "../api",
      env: { ...localDbEnv(), PORT: String(API_PORT) },
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `node --import tsx scripts/game-data.ts && vite build && vite preview --port ${WEB_PORT} --strictPort`,
      env: { API_PORT: String(API_PORT) },
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `vite --port ${DEV_PORT} --strictPort`,
      env: { API_PORT: String(API_PORT) },
      url: `http://localhost:${DEV_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
