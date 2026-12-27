/**
 * Places seen without the page's help (#374): a Nykarleby landmark the page does not list and that
 * is not `nearby`. Two kinds of evidence count, never memory alone:
 * - `printed text: …`: text printed on the image (a postcard's caption) names a gazetteer place;
 * - `landmark looks: …`: one of the landmarks in data/derived/landmark-looks.json, and the picture
 *   clearly matches its looks.
 * Both use `via: "landmark"`. Any gazetteer name is accepted for printed text; for landmark looks
 * only the names in landmark-looks.json.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { LandmarkLooks } from "@tuttemuj/schema";
import { Schema } from "effect";

export const PRINTED_TEXT = /^printed text\b/i;
export const LANDMARK_LOOKS = /^landmark looks\b/i;

/** The landmark names in data/derived/landmark-looks.json, most seen first. */
export const readLandmarkLookNames = async (dataDir: string): Promise<string[]> => {
  const raw: unknown = JSON.parse(
    await readFile(join(dataDir, "derived", "landmark-looks.json"), "utf8"),
  );
  return Schema.decodeUnknownSync(LandmarkLooks)(raw).map((l) => l.name);
};

type DraftPlace = { name: string; via: string; evidence: string };

/** Problems with one draft place's evidence tag; `name` is already the gazetteer main name. */
export const evidenceProblems = (
  url: string,
  p: DraftPlace,
  name: string | undefined,
  lookNames: ReadonlySet<string>,
): string[] => {
  const tagged = PRINTED_TEXT.test(p.evidence) || LANDMARK_LOOKS.test(p.evidence);
  return [
    ...(tagged && p.via !== "landmark"
      ? [`${url}: place "${p.name}" with ${p.evidence.split(":")[0]} evidence needs via "landmark"`]
      : []),
    ...(LANDMARK_LOOKS.test(p.evidence) && name !== undefined && !lookNames.has(name)
      ? [`${url}: place "${p.name}" is not in landmark-looks.json, so not a landmark-looks match`]
      : []),
  ];
};
