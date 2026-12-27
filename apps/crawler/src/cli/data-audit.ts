/**
 * Offline consistency checks of data/ (#296). Prints counts per check; `--all` lists every finding.
 * Exits 1 on an error (a fact without a crawled source, a place outside the area, two places on one
 * point), so CI fails. Warnings are for the owner to decide. No requests to any site.
 */
import { readFileSync } from "node:fs";
import type { AuditFinding } from "@tuttemuj/schema";
import { checkDates } from "../audit/dates.ts";
import { checkImagePlaceExclusions } from "../audit/image-exclusions.ts";
import { loadAuditData } from "../audit/load.ts";
import { checkPeople } from "../audit/people.ts";
import { checkPlaces } from "../audit/places.ts";
import { checkScenes } from "../audit/scenes.ts";
import { checkSources } from "../audit/sources.ts";
import { PageCache } from "../cache.ts";
import { loadConfig } from "../config.ts";

const { DATA_DIR, CACHE_DIR } = loadConfig();
const data = await loadAuditData(DATA_DIR);
const cache = new PageCache(CACHE_DIR);

let cached = 0;
/**
 * The page's HTML from .cache/pages, attributes included (captions often sit in `alt` and `title`).
 * Only searched for years, never kept or printed.
 */
const pageText = (url: string): string | undefined => {
  try {
    const html = readFileSync(cache.pathFor(url), "latin1");
    cached += 1;
    return html;
  } catch {
    return undefined;
  }
};

const findings: AuditFinding[] = [
  ...checkSources(data),
  ...checkDates(data, pageText),
  ...checkPlaces(data),
  ...checkImagePlaceExclusions(data),
  ...checkPeople(data),
  ...checkScenes(data),
];

const counts = new Map<string, number>();
for (const f of findings) {
  const key = `${f.check}\t${f.severity}\t${f.kind}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
console.log(
  `Audited ${data.pages.length} pages, ${data.people.length} people, ${data.gazetteer.length} gazetteer entries, ${data.scenes.length} image scenes.`,
);
if (cached === 0) console.log("No .cache/pages: the year-not-on-page check was skipped.");
for (const [key, n] of [...counts].sort()) console.log(`${key}\t${n}`);

const errors = findings.filter((f) => f.severity === "error");
const listed = process.argv.includes("--all") ? findings : errors;
for (const f of listed)
  console.log(`${f.severity}\t${f.check}/${f.kind}\t${f.detail}\t${f.where ?? ""}`);

if (errors.length > 0) {
  console.error(`${errors.length} error(s).`);
  process.exit(1);
}
console.log(findings.length === 0 ? "All clean." : "No errors.");
