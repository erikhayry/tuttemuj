/** Print how many events the sensitive rules flag, and with `--all` list them (offline). */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { PageExtraction } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { categoryOf, loadSensitiveFilter } from "../game/sensitive.ts";

const { DATA_DIR } = loadConfig();
const sensitive = await loadSensitiveFilter(DATA_DIR);
const pageDir = join(DATA_DIR, "pages");

let events = 0;
const flagged: { category: string; year: number | undefined; title: string; url: string }[] = [];
for (const file of (await readdir(pageDir, { recursive: true })).sort()) {
  if (!file.endsWith(".json")) continue;
  const page = Schema.decodeUnknownSync(PageExtraction)(
    JSON.parse(await readFile(join(pageDir, file), "utf8")),
  );
  for (const e of page.events) {
    events += 1;
    if (!sensitive.event(page.sourceUrl, e)) continue;
    const category = categoryOf(`${e.title}. ${e.description ?? ""}`) ?? "hand list";
    flagged.push({ category, year: e.date?.year, title: e.title, url: page.sourceUrl });
  }
}

const counts: Record<string, number> = {};
for (const f of flagged) counts[f.category] = (counts[f.category] ?? 0) + 1;
console.log(`${flagged.length} of ${events} events are sensitive.`, counts);
if (process.argv.includes("--all"))
  for (const f of flagged) console.log(`${f.category}\t${f.year ?? ""}\t${f.title}\t${f.url}`);
