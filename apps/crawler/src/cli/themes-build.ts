/**
 * Build data/game/themes.json: gamification theme tags for pages and places (docs/gamification.md).
 * Reads data/pages and data/entities/places.json only. No requests to the site.
 *
 *   pnpm --filter @tuttemuj/crawler themes:build            # write the file, print counts
 *   pnpm --filter @tuttemuj/crawler themes:build --review 15  # also print 15 random hits per theme
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  PageExtraction,
  PlaceEntity,
  THEME_RULES_VERSION,
  type Theme,
  ThemeTags,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { placeThemes } from "../game/place-themes.ts";
import { pageThemeHits, THEMES, type ThemeHit } from "../game/theme-rules.ts";

const config = loadConfig();
const reviewArg = process.argv.indexOf("--review");
const reviewN = reviewArg >= 0 ? Number(process.argv[reviewArg + 1] ?? 15) : 0;

const pages: PageExtraction[] = [];
const dir = join(config.DATA_DIR, "pages");
for (const file of (await readdir(dir, { recursive: true }))
  .sort()
  .filter((f) => f.endsWith(".json"))) {
  pages.push(
    Schema.decodeUnknownSync(PageExtraction)(JSON.parse(await readFile(join(dir, file), "utf8"))),
  );
}
const places = Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
  JSON.parse(await readFile(join(config.DATA_DIR, "entities", "places.json"), "utf8")),
);

const hits = new Map<string, ThemeHit[]>();
for (const page of pages) {
  const h = pageThemeHits(page);
  if (h.length > 0) hits.set(page.sourceUrl, h);
}
const pageTags = new Map([...hits].map(([u, h]) => [u, h.map((x) => x.theme)] as const));
// Only located places (the Nykarleby ones with coordinates) get tags: a badge or gem needs a
// point to walk to.
const placeTags = placeThemes(
  places.filter((p) => p.location),
  pages,
  pageTags,
);

const sorted = <V>(m: Map<string, V>) => [...m].sort(([a], [b]) => a.localeCompare(b));
const tags = Schema.decodeUnknownSync(ThemeTags)({
  rulesVersion: THEME_RULES_VERSION,
  pages: Object.fromEntries(sorted(pageTags)),
  places: Object.fromEntries(
    sorted(placeTags).map(([id, s]) => [id, THEMES.filter((t) => s.has(t))]),
  ),
});
const out = join(config.DATA_DIR, "game");
await mkdir(out, { recursive: true });
await writeFile(join(out, "themes.json"), `${JSON.stringify(tags, null, 2)}\n`);

const count = (m: Map<string, Iterable<Theme>>, t: Theme) =>
  [...m.values()].filter((v) => [...v].includes(t)).length;
for (const t of THEMES) {
  console.log(`${t}: ${count(pageTags, t)} pages, ${count(placeTags, t)} places`);
}
console.log(`${pageTags.size} of ${pages.length} pages and ${placeTags.size} places tagged.`);

if (reviewN > 0) {
  const byUrl = new Map(pages.map((p) => [p.sourceUrl, p]));
  for (const t of THEMES) {
    const urls = [...hits].filter(([, h]) => h.some((x) => x.theme === t));
    const sample = urls.sort(() => Math.random() - 0.5).slice(0, reviewN);
    console.log(`\n== ${t} ==`);
    for (const [url, h] of sample) {
      const hit = h.find((x) => x.theme === t);
      const page = byUrl.get(url);
      console.log(`- [${hit?.signals.join(", ")}] ${page?.title} — ${page?.summary.slice(0, 160)}`);
    }
  }
}
