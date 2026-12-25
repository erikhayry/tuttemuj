/**
 * Feature test for the Vercel Function (`pnpm --filter @tuttemuj/api test:web-handler`). It builds
 * the same bundle Vercel deploys, loads the function entry `api/index.js` and sends it `/api/...`
 * requests, against the local seeded database (`pnpm test:db` first). No Vercel login or deploy.
 */
import assert from "node:assert/strict";
import { ButtonsResponse } from "@tuttemuj/schema";
import { Schema } from "effect";
import { localDbEnv } from "./local-db.ts";

// Set the local database before the handler module reads the environment.
Object.assign(process.env, localDbEnv());
// The entry is plain JS with no types, so it is loaded by a path in a variable and typed here.
const entryPath = new URL("../../../api/index.js", import.meta.url).href;
type FetchHandler = { default: { fetch: (request: Request) => Promise<Response> } };
const fn = ((await import(entryPath)) as FetchHandler).default;

const get = (path: string) => fn.fetch(new Request(`https://tuttemuj.test${path}`));

const health = await get("/api/health");
assert.equal(health.status, 204, "/api/health answers 204");

const res = await get("/api/buttons?lat=63.5225&lng=22.5306");
assert.equal(
  res.status,
  200,
  `/api/buttons answers 200, got ${res.status}: ${await res.clone().text()}`,
);
const { buttons } = Schema.decodeUnknownSync(ButtonsResponse)(await res.json());
assert.ok(buttons.length > 0, "the seeded database has buttons near Torget");

// A path the API does not have is a 404 from the API, not the app's index page.
assert.equal((await get("/api/nope")).status, 404, "unknown /api paths answer 404");

console.log(`Web handler OK: health 204, ${buttons.length} buttons near Torget, unknown path 404.`);
// The handler keeps the Layer (and its Supabase client) open for the next request; end the test.
process.exit(0);
