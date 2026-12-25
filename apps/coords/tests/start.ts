// Starts the coords tool for the feature test on a fresh copy of the fixture, so each run begins
// from the same files and the real data/ is never read or written.
import { cp, rm } from "node:fs/promises";
import { API_PORT, FIXTURE_DIR, PAGE_PORT, TEST_DATA_DIR } from "./paths.ts";

await rm(TEST_DATA_DIR, { recursive: true, force: true });
await cp(FIXTURE_DIR, TEST_DATA_DIR, { recursive: true });

// `env.ts` reads these when it is first imported, so set them before importing the server.
process.env.DATA_DIR = TEST_DATA_DIR;
process.env.COORDS_PORT = String(PAGE_PORT);
process.env.COORDS_API_PORT = String(API_PORT);
await import("../src/server/server.ts");
