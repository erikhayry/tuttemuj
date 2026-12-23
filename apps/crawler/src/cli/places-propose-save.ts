/**
 * Check Claude's drafts in .cache/coords/proposals.json and add them to
 * data/sources/coord-proposals.json. Every draft must name an unlocated gazetteer entry, and a
 * point must be in the Nykarleby area (`GeoPoint`) and say where it comes from.
 *
 * Usage: pnpm --filter @tuttemuj/crawler places:propose-save
 */
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { COORDS_PROPOSE_VERSION, CoordsProposalDraft } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { normalizeName } from "../gazetteer/build.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import { readProposals, writeProposals } from "../gazetteer/proposals.ts";

const config = loadConfig();
const draftPath = join(config.CACHE_DIR, "coords", "proposals.json");
const drafts = Schema.decodeUnknownSync(Schema.Array(CoordsProposalDraft))(
  JSON.parse(await readFile(draftPath, "utf8")),
);

const unlocated = new Set(
  (await readGazetteerEntries(config.DATA_DIR)).filter((e) => !e.location).map((e) => e.name),
);
const problems = drafts.flatMap((d) => {
  const name = normalizeName(d.name);
  if (!unlocated.has(name)) return [`${d.name}: not an unlocated gazetteer name`];
  if (d.location && !d.source) return [`${d.name}: a point needs a source`];
  if (d.source === "osm" && !d.osmUrl) return [`${d.name}: an osm point needs osmUrl`];
  return [];
});
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const proposedAt = new Date().toISOString();
const saved = drafts.map((d) => ({
  ...d,
  name: normalizeName(d.name),
  skillVersion: COORDS_PROPOSE_VERSION,
  proposedAt,
}));
await writeProposals(config.DATA_DIR, [...(await readProposals(config.DATA_DIR)), ...saved]);
await rm(draftPath);
const withPoint = saved.filter((d) => d.location).length;
console.log(
  `Saved ${saved.length} proposals: ${withPoint} with a point, ${saved.length - withPoint} without.`,
);
