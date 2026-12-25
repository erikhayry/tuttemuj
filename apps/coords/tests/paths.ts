import { fileURLToPath } from "node:url";

/** The seeded data folder, checked in. Never written to. */
export const FIXTURE_DIR = fileURLToPath(new URL("fixture", import.meta.url));
/** A fresh copy of the fixture that the tool runs on and writes to (gitignored). */
export const TEST_DATA_DIR = fileURLToPath(new URL("../.test-data", import.meta.url));
/** The real data/ folder, which a test run must leave alone. */
export const REAL_DATA_DIR = fileURLToPath(new URL("../../../data", import.meta.url));

// Ports of their own, so a running `pnpm coords` (5175, 8790) is not reused or disturbed.
export const PAGE_PORT = 5375;
export const API_PORT = 8890;
