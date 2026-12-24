/**
 * The next unlocated places for `/coords-propose`, most mentioned first, skipping places located or
 * ignored by hand and places that already have a proposal. Prints, per place, what the pages say,
 * located places named with it, page text around the name and OpenStreetMap hits.
 *
 * The output holds page text, so it goes to stdout only and is never written to a file.
 *
 * Usage: pnpm --filter @tuttemuj/crawler places:propose-next [count=20] [--kind building]
 *
 * `--kind <kind>` keeps only places of that kind (see `PlaceKind` in packages/schema).
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { IgnoredPlace, ManualPlace, PageExtraction, PlaceKind } from "@tuttemuj/schema";
import { Schema } from "effect";
import { PageCache } from "../cache.ts";
import { loadConfig } from "../config.ts";
import { normalizeName } from "../gazetteer/build.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import { proposalsByName, readProposals } from "../gazetteer/proposals.ts";
import { proposeContext } from "../gazetteer/propose-context.ts";
import { rankUnlocated } from "../gazetteer/unlocated.ts";

const args = process.argv.slice(2);
const count = Number(args.find((a) => /^\d+$/.test(a)) ?? 20);
const kindArg = args.includes("--kind") ? args[args.indexOf("--kind") + 1] : undefined;
// Validate the CLI input like any other I/O boundary: an unknown kind throws with the allowed list.
const kind = kindArg === undefined ? undefined : Schema.decodeUnknownSync(PlaceKind)(kindArg);
const config = loadConfig();
// Generic on purpose: no personal details go to outside services. Override with OSM_USER_AGENT.
const userAgent =
  process.env.OSM_USER_AGENT ?? "TuttemujBot/0.1 (coordinate proposals; low volume, 1 req/s)";

const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

const pagesDir = join(config.DATA_DIR, "pages");
const pages: PageExtraction[] = [];
for (const file of (await readdir(pagesDir, { recursive: true })).filter((f) =>
  f.endsWith(".json"),
)) {
  pages.push(Schema.decodeUnknownSync(PageExtraction)(await readJson(join(pagesDir, file))));
}
const SITE = /^https:\/\/www\.nykarlebyvyer\.nu\//;
const byPath = new Map(pages.map((p) => [p.sourceUrl.replace(SITE, ""), p]));

const entries = await readGazetteerEntries(config.DATA_DIR);
const byName = new Map(entries.map((e) => [e.name, e]));
const sources = join(config.DATA_DIR, "sources");
const manual = Schema.decodeUnknownSync(Schema.Array(ManualPlace))(
  await readJson(join(sources, "manual-places.json")),
);
const ignored = Schema.decodeUnknownSync(Schema.Array(IgnoredPlace))(
  await readJson(join(sources, "ignored-places.json")),
);
const done = new Set([
  ...manual.filter((p) => p.location).map((p) => normalizeName(p.name)),
  ...ignored.map((p) => normalizeName(p.name)),
  ...proposalsByName(await readProposals(config.DATA_DIR)).keys(),
]);

const open = rankUnlocated(entries, pages).filter(
  (p) => !done.has(p.name) && (kind === undefined || p.kind === kind),
);
const cache = new PageCache(config.CACHE_DIR);
const out = [];
for (const place of open.slice(0, count)) {
  const entry = byName.get(place.name);
  if (!entry) continue;
  out.push(await proposeContext({ place, entry, pages: byPath, cache, userAgent }));
  console.error(`${out.length}/${Math.min(count, open.length)} ${place.name}`);
}
console.log(JSON.stringify(out, null, 2));
console.error(`${open.length} places without a location or proposal; showing ${out.length}.`);
