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
  currentScenes,
  ImageClassification,
  ImageReviews,
  ImageScene,
  PageExtraction,
  PlaceEntity,
  type Theme,
  Viewpoints,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { BADGE_SPECS } from "../game/badge-list.ts";
import { collectFacts } from "../game/facts.ts";
import { type Inputs, resolveBadge } from "../game/resolve.ts";
import { loadSensitiveFilter } from "../game/sensitive.ts";
import { viewpointPhotos } from "../game/viewpoint-photos.ts";
import { applyImagePlaceExclusions } from "../images/image-place-exclusions.ts";
import { readJsonl } from "../jsonl.ts";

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
const read: PageExtraction[] = [];
for (const file of (await readdir(pageDir, { recursive: true })).sort())
  if (file.endsWith(".json"))
    read.push(Schema.decodeUnknownSync(PageExtraction)(await readJson(join(pageDir, file))));
// Image facts lose places their image doesn't show (#382), so photo badges don't count them.
const pages = await applyImagePlaceExclusions(DATA_DIR, read);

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

// Latest row per image, `sameAs` cameras shared (#319), no bearing from a mirrored scan (#340).
const scenes = currentScenes(
  await readJsonl(join(DATA_DIR, "derived", "image-scenes.jsonl"), ImageScene),
);
const viewpoints = Schema.decodeUnknownSync(Viewpoints)(
  await readJson(join(DATA_DIR, "sources", "viewpoints.json")),
);

const inputs: Inputs = {
  facts: collectFacts(places, pages, sensitive),
  themes: await readThemes(),
  cameraSpots: scenes.length > 0 ? scenes.filter((s) => s.camera).length : undefined,
  viewpoints,
  viewpointPhotos: viewpointPhotos({
    viewpoints,
    scenes,
    imageClasses: await readJsonl(join(DATA_DIR, "images.jsonl"), ImageClassification),
    imageReviews: Schema.decodeUnknownSync(ImageReviews)(
      await readJson(join(DATA_DIR, "sources", "image-reviews.json")),
    ),
    skippedPages: skipped,
  }),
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
