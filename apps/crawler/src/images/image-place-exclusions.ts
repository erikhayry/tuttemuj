import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  FrontierEntry,
  ImagePlaceExclusion,
  type PageExtraction,
  withoutExcludedImagePlaces,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { readJsonl } from "../jsonl.ts";

/**
 * data/sources/image-place-exclusions.json (#382), checked against its schema. A missing file (a
 * test fixture) is no exclusions.
 */
export const readImagePlaceExclusions = async (
  dataDir: string,
): Promise<readonly ImagePlaceExclusion[]> => {
  const text = await readFile(
    join(dataDir, "sources", "image-place-exclusions.json"),
    "utf8",
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "[]";
    throw error;
  });
  return Schema.decodeUnknownSync(Schema.Array(ImagePlaceExclusion))(JSON.parse(text));
};

/**
 * `withoutExcludedImagePlaces` with the exclusions (and the frontier, when not given) read from
 * `dataDir`: the builders call it right after reading data/pages, so an excluded image never links
 * to the place while the page keeps its own link.
 */
export const applyImagePlaceExclusions = async <P extends PageExtraction>(
  dataDir: string,
  pages: readonly P[],
  frontier?: readonly FrontierEntry[],
): Promise<P[]> =>
  withoutExcludedImagePlaces(
    pages,
    frontier ?? (await readJsonl(join(dataDir, "frontier.jsonl"), FrontierEntry)),
    await readImagePlaceExclusions(dataDir),
  );
