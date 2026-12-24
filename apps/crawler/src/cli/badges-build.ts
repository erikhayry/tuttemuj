/**
 * Build data/game/badges.json from the hand list in game/badge-list.ts and the facts in data/.
 * Offline and deterministic. Fails if a badge cannot be earned. Theme badges are included once
 * data/game/themes.json exists.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  Badge,
  BadgeThemesFile,
  GeoPoint,
  PageExtraction,
  PlaceEntity,
  type Theme,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { BADGE_SPECS } from "../game/badge-list.ts";
import { collectFacts } from "../game/facts.ts";
import { type Inputs, resolveBadge } from "../game/resolve.ts";
import { loadSensitiveFilter } from "../game/sensitive.ts";

const { DATA_DIR } = loadConfig();
const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));
/** The file's text, or undefined when it does not exist. */
const readOptional = (path: string): Promise<string | undefined> =>
  readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });

const places = Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
  await readJson(join(DATA_DIR, "entities", "places.json")),
);
const pageDir = join(DATA_DIR, "pages");
const pages: PageExtraction[] = [];
for (const file of (await readdir(pageDir, { recursive: true })).sort())
  if (file.endsWith(".json"))
    pages.push(Schema.decodeUnknownSync(PageExtraction)(await readJson(join(pageDir, file))));

const sensitive = await loadSensitiveFilter(DATA_DIR);
// Theme badges count opened pages: never one that is about something sensitive.
const skipped = new Set<string>(pages.filter((p) => sensitive.page(p)).map((p) => p.sourceUrl));

const readThemes = async (): Promise<Inputs["themes"]> => {
  const text = await readOptional(join(DATA_DIR, "game", "themes.json"));
  if (text === undefined) return undefined;
  const file = Schema.decodeUnknownSync(BadgeThemesFile)(JSON.parse(text));
  const byTheme = new Map<Theme, string[]>();
  for (const [url, themes] of Object.entries(file.pages).sort(([a], [b]) => a.localeCompare(b)))
    for (const theme of skipped.has(url) ? [] : themes)
      byTheme.set(theme, [...(byTheme.get(theme) ?? []), url]);
  return byTheme;
};

// Only the camera point matters here, so the scene rows are decoded just that far.
const Scene = Schema.Struct({
  camera: Schema.optionalKey(Schema.Struct({ location: GeoPoint })),
});
const readCameraSpots = async (): Promise<number | undefined> => {
  const text = await readOptional(join(DATA_DIR, "derived", "image-scenes.jsonl"));
  return text
    ?.split("\n")
    .filter((line) => line.trim() !== "")
    .filter((line) => Schema.decodeUnknownSync(Scene)(JSON.parse(line)).camera).length;
};

const inputs: Inputs = {
  facts: collectFacts(places, pages, sensitive),
  themes: await readThemes(),
  cameraSpots: await readCameraSpots(),
};
const resolved = BADGE_SPECS.flatMap((spec) => resolveBadge(spec, inputs) ?? []);

const impossible = resolved.filter((r) => r.available !== undefined && r.available < r.needed);
if (impossible.length > 0)
  throw new Error(
    `badges:build: cannot be earned: ${impossible
      .map((r) => `${r.badge.id} (${r.available}/${r.needed} ${r.unit})`)
      .join(", ")}`,
  );

await mkdir(join(DATA_DIR, "game"), { recursive: true });
const catalogue = Schema.encodeSync(Schema.Array(Badge))(resolved.map((r) => r.badge));
await writeFile(join(DATA_DIR, "game", "badges.json"), `${JSON.stringify(catalogue, null, 2)}\n`);

console.table(
  Object.fromEntries(
    resolved.map((r) => [
      r.badge.id,
      {
        needs: r.needed,
        qualify: r.available ?? "-",
        unit: r.unit,
        pages: r.pages ?? "-",
      },
    ]),
  ),
);
console.log(`${resolved.length} badges written to data/game/badges.json.`);
if (!inputs.themes) console.log("No data/game/themes.json: theme badges left out.");
