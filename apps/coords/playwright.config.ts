import { defineConfig } from "@playwright/test";
import { PAGE_PORT } from "./tests/paths.ts";

// The coords tool's feature test (docs/testing.md): the real tool (Effect API + Vite page) on a
// copy of a small seeded data folder. No Supabase needed.
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  // The tool keeps its state in the files, so a retry would start from a changed copy.
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PAGE_PORT}` },
  webServer: {
    // Node directly, not pnpm, so stopping it also stops the server.
    command: "node --import tsx tests/start.ts",
    url: `http://localhost:${PAGE_PORT}`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
