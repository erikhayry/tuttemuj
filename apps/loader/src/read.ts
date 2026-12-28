import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  currentScenes,
  FrontierEntry,
  ImageClassification,
  ImagePlaceExclusion,
  ImageReviews,
  ImageScene,
  latestScenes,
  PageExtraction,
  PageGroup,
  PlaceEntity,
  withoutExcludedImagePlaces,
} from "@tuttemuj/schema";
import { Schema } from "effect";

/** Read and validate the files the database is built from. */
export async function readData(dataDir: string) {
  const pagesDir = join(dataDir, "pages");
  const files = (await readdir(pagesDir, { recursive: true })).filter((f) => f.endsWith(".json"));
  const pages = await Promise.all(
    files.map(async (f) =>
      Schema.decodeUnknownSync(PageExtraction)(
        JSON.parse(await readFile(join(pagesDir, f), "utf8")),
      ),
    ),
  );
  const json = async <S extends Schema.ConstraintDecoder<unknown>>(
    file: string,
    schema: S,
  ): Promise<S["Type"]> =>
    Schema.decodeUnknownSync(schema)(
      JSON.parse(await readFile(join(dataDir, "entities", file), "utf8")),
    );
  // One JSON value per line; a missing file is an empty list (images.jsonl exists after the first
  // `images:classify` run).
  const jsonl = async <S extends Schema.ConstraintDecoder<unknown>>(
    file: string,
    schema: S,
  ): Promise<S["Type"][]> => {
    let text: string;
    try {
      text = await readFile(join(dataDir, file), "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw err;
    }
    return text
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => Schema.decodeUnknownSync(schema)(JSON.parse(l)));
  };
  const frontier = await jsonl("frontier.jsonl", FrontierEntry);
  // Places a describe batch found an image doesn't show (#382); a missing file is none.
  // Only a missing file is skipped: a broken one still throws when it is decoded.
  const imagePlaceExclusions = Schema.decodeUnknownSync(Schema.Array(ImagePlaceExclusion))(
    JSON.parse(
      await readFile(join(dataDir, "sources", "image-place-exclusions.json"), "utf8").catch(
        (err: NodeJS.ErrnoException) => {
          if (err.code === "ENOENT") return "[]";
          throw err;
        },
      ),
    ),
  );
  const sceneRows = await jsonl("derived/image-scenes.jsonl", ImageScene);
  return {
    // Where each page's large images are, and what Jev said about them.
    frontier,
    imageClasses: await jsonl("images.jsonl", ImageClassification),
    // Claude's yes/no answers for images Jev was unsure about (#117); a missing file is none.
    imageReviews: await readFile(join(dataDir, "sources", "image-reviews.json"), "utf8").then(
      (t) => Schema.decodeUnknownSync(ImageReviews)(JSON.parse(t)),
      () => [],
    ),
    // Our image descriptions, the latest row per image (#340); their era checks page years (#358).
    imageScenes: currentScenes(sceneRows),
    // The same rows before `sameAs` copies share places, so a shared place can be marked (#392).
    ownScenes: latestScenes(sceneRows),
    imagePlaceExclusions,
    // Image facts without those places, so `image_fact_places` skips them; page links stay.
    pages: withoutExcludedImagePlaces(pages, frontier, imagePlaceExclusions),
    places: await json("places.json", Schema.Array(PlaceEntity)),
    groups: await json("page-groups.json", Schema.Array(PageGroup)),
  };
}
