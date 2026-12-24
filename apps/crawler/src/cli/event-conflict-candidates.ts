/**
 * Write .cache/event-conflicts/candidates.json: groups of events that pages may date differently
 * (#168). Leads for a person to review into data/derived/event-conflicts.json; never shown to users.
 * Reads data/pages and data/entities only. No requests to the site.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { EventConflictCandidates, PageExtraction, PageGroup } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { type EventRow, findCandidates, type SpanRow } from "../conflicts/candidates.ts";
import { eventStage, eventType } from "../conflicts/classify.ts";
import { normalizeName } from "../gazetteer/build.ts";

const config = loadConfig();
const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

// Each page group counts once: map every duplicate (e.g. the English copy) to its primary.
const groups = Schema.decodeUnknownSync(Schema.Array(PageGroup))(
  await readJson(join(config.DATA_DIR, "entities", "page-groups.json")),
);
const primaryOf = new Map(groups.flatMap((g) => g.duplicates.map((d) => [d.url, g.primary])));

// Entity lookup by name, preferring an entity that lists the page. Effect: a Struct with only the
// fields we need still decodes the full entity; other keys are dropped (like Zod's default strip).
const Entity = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  aliases: Schema.Array(Schema.String),
  pages: Schema.Array(Schema.String),
});
type Entity = typeof Entity.Type;
async function nameIndex(file: string) {
  const list = Schema.decodeUnknownSync(Schema.Array(Entity))(
    await readJson(join(config.DATA_DIR, "entities", file)),
  );
  const byName = new Map<string, Entity[]>();
  for (const e of list)
    for (const n of [e.name, ...e.aliases])
      byName.set(normalizeName(n), [...(byName.get(normalizeName(n)) ?? []), e]);
  return (name: string, page: string): string | undefined => {
    const hits = byName.get(normalizeName(name)) ?? [];
    return (hits.find((e) => e.pages.includes(page)) ?? hits[0])?.id;
  };
}
const placeId = await nameIndex("places.json");
const personId = await nameIndex("people.json");

const rows: EventRow[] = [];
const spans: SpanRow[] = [];
const seen = new Set<string>();
const dir = join(config.DATA_DIR, "pages");
for (const file of (await readdir(dir, { recursive: true })).filter((f) => f.endsWith(".json"))) {
  const page = Schema.decodeUnknownSync(PageExtraction)(await readJson(join(dir, file)));
  const url = primaryOf.get(page.sourceUrl) ?? page.sourceUrl;
  for (const ev of page.events) {
    const type = eventType(ev.title);
    if (!type || !ev.date || ev.date.circa) continue;
    const person = type === "born" || type === "died";
    const names = person ? ev.people : ev.places;
    const ids = names.flatMap((n) => (person ? personId : placeId)(n, page.sourceUrl) ?? []);
    const town = type === "fire" && (ids.length === 0 || /stadsbrand/i.test(ev.title));
    const subjects = town ? ["town"] : [...new Set(ids)];
    const { year, month, day, endYear } = ev.date;
    if (endYear !== undefined) {
      for (const subject of subjects) spans.push({ type, subject, year, endYear });
      continue;
    }
    for (const subject of subjects) {
      // A duplicate page repeats its primary's events: keep each (page, event, subject) once.
      const key = `${url}|${type}|${subject}|${year}-${month}-${day}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ page: url, title: ev.title, type, stage: eventStage(ev.title), subject, year });
      const row = rows.at(-1) as EventRow;
      if (month !== undefined) row.month = month;
      if (day !== undefined) row.day = day;
    }
  }
}

const { candidates, stageGroups } = findCandidates(rows, spans);
const flagged = candidates.length + stageGroups.length;
const stages = stageGroups.length;
const out = join(config.CACHE_DIR, "event-conflicts");
await mkdir(out, { recursive: true });
const result = Schema.decodeUnknownSync(EventConflictCandidates)({
  builtAt: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
  counts: { events: rows.length, flagged, stages },
  candidates,
  stageGroups,
});
await writeFile(join(out, "candidates.json"), `${JSON.stringify(result, null, 2)}\n`);
console.log(
  `${rows.length} event rows → ${flagged} flagged, ${stages} dropped as build stages, ` +
    `${candidates.length} candidates → ${join(out, "candidates.json")}`,
);
