import { fileURLToPath } from "node:url";

// Both Playwright configs use this to decide which database the test server talks to.
// Tests never touch production (docs/testing.md), so the root `.env` is never read here.

const ENV_TEST = fileURLToPath(new URL("../../../.env.test", import.meta.url));

/** The local test database's address and key. Refuses any address that is not this machine. */
export const localDbEnv = () => {
  try {
    // Written by `pnpm test:db`. Variables that are already set win over the file.
    process.loadEnvFile(ENV_TEST);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  // Without a database the server still starts, so tests that need no data can run.
  const url = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
  const key = process.env.SUPABASE_SECRET_KEY ?? "sb_secret_no_test_database";
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Refusing to test against ${host}: the test database must be local.`);
  }
  return { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key };
};
