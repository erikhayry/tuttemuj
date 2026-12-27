/**
 * Append image-place exclusions (#385) to data/sources/image-place-exclusions.json by hand, e.g.
 * for a contradiction found after a batch was saved. A describe batch normally puts them in
 * .cache/images-describe/exclusions.json and `images:describe-save` adds them.
 *
 * Input: a JSON file with an array of `{ imageUrl, place, reason, reportedIn }` (ImagePlaceExclusion).
 * Rows are schema-checked, must name a place an image fact for that image gives, and a row already
 * saved (same image and place, case ignored) is skipped. Nothing is written if any row is wrong.
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:exclude-place <rows.json>
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadConfig } from "../config.ts";
import {
  appendImagePlaceExclusions,
  checkNewImagePlaceExclusions,
} from "../images/add-image-exclusions.ts";

const file = process.argv[2];
if (!file) {
  console.error("Usage: images:exclude-place <rows.json>");
  process.exit(1);
}
const config = loadConfig();
// pnpm --filter runs in apps/crawler, so a relative path is taken from where the user stood.
const input: unknown = JSON.parse(
  await readFile(resolve(process.env.INIT_CWD ?? process.cwd(), file), "utf8"),
);
const { existing, fresh, skipped, problems } = await checkNewImagePlaceExclusions(
  config.DATA_DIR,
  input,
);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
await appendImagePlaceExclusions(config.DATA_DIR, existing, fresh);
console.log(`Added ${fresh.length} image-place exclusions (${skipped.length} already listed).`);
