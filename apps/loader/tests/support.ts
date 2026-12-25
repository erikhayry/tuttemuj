import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import type { PageExtraction, PageGroup, PlaceEntity } from "@tuttemuj/schema";
import { Schema } from "effect";
import { localDbEnv } from "../../api/tests/local-db.ts";

// Shared by the loader feature tests: a data folder on disk, the CLI commands, and the database.
// `localDbEnv` refuses any database that is not on this machine, so production is never touched.

const LOADER = fileURLToPath(new URL("..", import.meta.url));
const run = promisify(execFile);

export const url = (n: string) => `https://www.nykarlebyvyer.nu/sidor/${n}.html`;

/** A page file with only what a test needs; the rest is the smallest valid extraction. */
export const page = (n: string, extra: Partial<PageExtraction> = {}): PageExtraction => ({
  sourceUrl: url(n),
  title: `Titel ${n}`,
  summary: `Sammanfattning ${n}`,
  topics: [],
  people: [],
  places: [],
  events: [],
  comicCandidate: null,
  contentHash: "h",
  extractionVersion: 1,
  model: "m",
  extractedAt: "2026-11-01T10:00:00.000Z",
  ...extra,
});

export const place = (id: string, pages: string[], extra: Partial<PlaceEntity> = {}) =>
  ({ id, name: id, kind: "landmark", aliases: [], gazetteerNames: [], pages, ...extra }) as const;

export type Data = {
  pages: PageExtraction[];
  places: PlaceEntity[];
  groups: PageGroup[];
};

/** Writes `data` the way `data/` is laid out (pages/, entities/) into a new temporary folder. */
export async function dataDir(data: Data): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "loader-test-"));
  await mkdir(join(dir, "pages"));
  await mkdir(join(dir, "entities"));
  await Promise.all(
    data.pages.map((p, i) => writeFile(join(dir, "pages", `${i}.json`), JSON.stringify(p))),
  );
  await writeFile(join(dir, "entities", "places.json"), JSON.stringify(data.places));
  await writeFile(join(dir, "entities", "page-groups.json"), JSON.stringify(data.groups));
  return dir;
}

export const removeDir = (dir: string) => rm(dir, { recursive: true, force: true });

/** Runs a loader command (`sync` or `embed`) on `dir`, as `pnpm --filter @tuttemuj/loader <cmd>` would. */
export async function loader(
  command: "sync" | "embed",
  dir: string,
  env: Record<string, string> = {},
): Promise<string> {
  const { stdout } = await run("node", ["--import", "tsx", `src/cli/${command}.ts`], {
    cwd: LOADER,
    // The root `.env` is never loaded (no `--env-file`), so only the local database is reachable.
    env: { ...process.env, ...localDbEnv(), DATA_DIR: dir, ...env },
  });
  return stdout;
}

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = localDbEnv();
export const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

/**
 * Every row of `table`, sorted by `order`, with the columns `schema` names, decoded by it: the
 * database is an I/O boundary, so what comes back is validated like any file or response.
 */
export async function rows<
  S extends Schema.ConstraintDecoder<unknown> & { readonly fields: Schema.Struct.Fields },
>(table: string, schema: S, order: (keyof S["fields"] & string)[]): Promise<S["Type"][]> {
  const columns = Object.keys(schema.fields).join(",");
  const query = order.reduce((q, c) => q.order(c), db.from(table).select(columns));
  const { data, error } = await query;
  if (error) throw new Error(`read ${table}: ${error.message}`);
  return (data ?? []).map((row) => Schema.decodeUnknownSync(schema)(row));
}

/**
 * Empties the test database so each test file starts from nothing. Every other table hangs off
 * `pages` or `places` with `on delete cascade`, so two deletes clear it all. (`sync` could do it too,
 * but it removes stale links one request at a time, which is slow for the whole fixture.)
 */
export async function emptyDatabase() {
  for (const [table, key] of [
    ["pages", "source_url"],
    ["places", "id"],
  ] as const) {
    // PostgREST refuses a delete without a filter; "key is not null" matches every row.
    const { error } = await db.from(table).delete().not(key, "is", null);
    if (error) throw new Error(`empty ${table}: ${error.message}`);
  }
}
