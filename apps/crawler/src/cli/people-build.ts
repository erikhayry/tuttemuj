/**
 * Build data/entities/people.json (canonical people) and people-review.json (suspected duplicates)
 * from data/sources/person-merges.json and data/pages. Offline, like entities-build for places.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PageExtraction, PersonEntity, PersonMerge, PersonReview } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { resolvePeople } from "../entities/people.ts";

const config = loadConfig();
// decodeUnknownSync checks the JSON against the schema and throws on a bad file (like Zod's .parse).
const merges = Schema.decodeUnknownSync(Schema.Array(PersonMerge))(
  JSON.parse(await readFile(join(config.DATA_DIR, "sources", "person-merges.json"), "utf8")),
);

const dir = join(config.DATA_DIR, "pages");
const pages: PageExtraction[] = [];
for (const file of (await readdir(dir, { recursive: true }))
  .sort()
  .filter((f) => f.endsWith(".json"))) {
  pages.push(
    Schema.decodeUnknownSync(PageExtraction)(JSON.parse(await readFile(join(dir, file), "utf8"))),
  );
}

const { entities, review } = resolvePeople(pages, merges);
const out = join(config.DATA_DIR, "entities");
await mkdir(out, { recursive: true });
await writeFile(
  join(out, "people.json"),
  `${JSON.stringify(Schema.decodeUnknownSync(Schema.Array(PersonEntity))(entities), null, 2)}\n`,
);
await writeFile(
  join(out, "people-review.json"),
  `${JSON.stringify(Schema.decodeUnknownSync(Schema.Array(PersonReview))(review), null, 2)}\n`,
);

const mentions = pages.reduce((n, p) => n + p.people.length, 0);
console.log(`${mentions} mentions -> ${entities.length} people, ${review.length} items to review.`);
