/**
 * Build data/game/gems.json (gamification gems, docs/gamification.md) from the offline files in
 * data/. Deterministic. With `--report`, also write docs/gems-top50.md for the owner to review.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  currentScenes,
  FrontierEntry,
  GemReviews,
  ImageClassification,
  ImageReviews,
  ImageScene,
  PageExtraction,
  PageGroup,
  PersonEntity,
  PlaceEntity,
  Viewpoints,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { loadSensitiveFilter } from "../game/sensitive.ts";
import { buildContext } from "../gems/context.ts";
import { factCandidates } from "../gems/fact.ts";
import { photoCandidates } from "../gems/photo.ts";
import { topReport } from "../gems/report.ts";
import { applyReviews, staleReviews, withoutDropped } from "../gems/review.ts";
import { selectCandidates, toGems } from "../gems/select.ts";
import { storyCandidates } from "../gems/story.ts";
import { applyImagePlaceExclusions } from "../images/image-place-exclusions.ts";
import { readJsonl } from "../jsonl.ts";

const config = loadConfig();
const data = config.DATA_DIR;
// Read a JSON file and check it against a schema (throws on a bad file, like Zod's .parse).
const json = async <S extends Schema.Decoder<unknown>>(path: string, schema: S) =>
  Schema.decodeUnknownSync(schema)(JSON.parse(await readFile(join(data, path), "utf8")));

const pageDir = join(data, "pages");
const files = (await readdir(pageDir, { recursive: true }))
  .sort()
  .filter((f) => f.endsWith(".json"));
const read = await Promise.all(
  files
    .sort()
    .map(async (f) =>
      Schema.decodeUnknownSync(PageExtraction)(
        JSON.parse(await readFile(join(pageDir, f), "utf8")),
      ),
    ),
);

const frontier = await readJsonl(join(data, "frontier.jsonl"), FrontierEntry);
// Image facts lose places their image doesn't show (#382) before photo gems are placed.
const pages = await applyImagePlaceExclusions(data, read, frontier);

const ctx = buildContext({
  pages,
  sensitive: await loadSensitiveFilter(data),
  places: await json("entities/places.json", Schema.Array(PlaceEntity)),
  people: await json("entities/people.json", Schema.Array(PersonEntity)),
  groups: await json("entities/page-groups.json", Schema.Array(PageGroup)),
  frontier,
  imageClasses: await readJsonl(join(data, "images.jsonl"), ImageClassification),
  // Image scenes from #131 (camera points, decades); a missing file means none yet.
  // The latest row per image, `sameAs` cameras shared (#319), mirrored bearings dropped (#340).
  scenes: currentScenes(await readJsonl(join(data, "derived", "image-scenes.jsonl"), ImageScene)),
  imageReviews: await json("sources/image-reviews.json", ImageReviews),
  viewpoints: await json("sources/viewpoints.json", Viewpoints),
});
const reviews = await json("sources/gem-reviews.json", GemReviews);

const candidates = [...storyCandidates(ctx), ...photoCandidates(ctx), ...factCandidates(ctx)];
const chosen = selectCandidates(withoutDropped(candidates, reviews));
const gems = applyReviews(toGems(chosen), reviews);
const stale = staleReviews(gems, reviews);
if (stale.length) console.warn(`${stale.length} gem reviews match no gem: ${stale.join(", ")}`);

await mkdir(join(data, "game"), { recursive: true });
await writeFile(join(data, "game", "gems.json"), `${JSON.stringify(gems, null, 2)}\n`);
if (process.argv.includes("--report"))
  await writeFile(join(data, "..", "docs", "gems-top50.md"), topReport(chosen, ctx));

const byKind = (k: string) => gems.filter((g) => g.kind === k).length;
console.log(
  `${candidates.length} candidates -> ${gems.length} gems on ${new Set(gems.map((g) => g.placeId)).size} places ` +
    `(story ${byKind("story")}, photo ${byKind("photo")}, fact ${byKind("fact")}; ` +
    `${gems.filter((g) => g.reviewed).length} reviewed).`,
);
