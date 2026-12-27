// Reads everything `data:audit` checks, decoded through the schemas (validation at the I/O boundary).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  DateReview,
  FrontierEntry,
  GazetteerEntry,
  ImagePlaceExclusion,
  ImageScene,
  latestScenes,
  PageExtraction,
  PersonEntity,
  PersonNotSame,
  PersonReview,
  PlaceEntity,
  PlaceMerge,
  SharedPoint,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { readJsonl } from "../jsonl.ts";

const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

/** Derived files whose page links must point at crawled pages (check 1). Path relative to data/. */
export const LINKED_FILES = [
  "entities/people.json",
  "entities/places.json",
  "entities/page-groups.json",
  "derived/event-conflicts.json",
  "game/badges.json",
  "game/gems.json",
  "sources/place-exclusions.json",
  "sources/sensitive-events.json",
] as const;

export type PageFile = { readonly file: string; readonly page: PageExtraction };

export async function loadAuditData(dataDir: string) {
  const pageDir = join(dataDir, "pages");
  const pages: PageFile[] = [];
  for (const file of (await readdir(pageDir, { recursive: true })).sort()) {
    if (!file.endsWith(".json")) continue;
    // `decodeUnknownSync` throws on a bad file, so a broken page fails the audit loudly.
    const page = Schema.decodeUnknownSync(PageExtraction)(await readJson(join(pageDir, file)));
    pages.push({ file: `pages/${file}`, page });
  }
  const linked: { file: string; json: unknown }[] = [];
  for (const file of LINKED_FILES) linked.push({ file, json: await readJson(join(dataDir, file)) });
  return {
    pages,
    linked,
    frontier: await readJsonl(join(dataDir, "frontier.jsonl"), FrontierEntry),
    gazetteer: Schema.decodeUnknownSync(Schema.Array(GazetteerEntry))(
      await readJson(join(dataDir, "gazetteer.json")),
    ),
    people: Schema.decodeUnknownSync(Schema.Array(PersonEntity))(
      await readJson(join(dataDir, "entities/people.json")),
    ),
    peopleReview: Schema.decodeUnknownSync(Schema.Array(PersonReview))(
      await readJson(join(dataDir, "entities/people-review.json")),
    ),
    personNotSame: Schema.decodeUnknownSync(Schema.Array(PersonNotSame))(
      await readJson(join(dataDir, "sources/person-not-same.json")),
    ),
    places: Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
      await readJson(join(dataDir, "entities/places.json")),
    ),
    placeMerges: Schema.decodeUnknownSync(Schema.Array(PlaceMerge))(
      await readJson(join(dataDir, "sources/place-merges.json")),
    ),
    sharedPoints: Schema.decodeUnknownSync(Schema.Array(SharedPoint))(
      await readJson(join(dataDir, "sources/shared-points.json")),
    ),
    dateReviews: Schema.decodeUnknownSync(Schema.Array(DateReview))(
      await readJson(join(dataDir, "sources/date-reviews.json")),
    ),
    imagePlaceExclusions: Schema.decodeUnknownSync(Schema.Array(ImagePlaceExclusion))(
      await readJson(join(dataDir, "sources/image-place-exclusions.json")),
    ),
    // A re-described image has a newer row that replaces the old one (#340).
    scenes: latestScenes(await readJsonl(join(dataDir, "derived/image-scenes.jsonl"), ImageScene)),
  };
}

// `Awaited<ReturnType<...>>` reads the type off the loader, so it is never written twice.
export type AuditData = Awaited<ReturnType<typeof loadAuditData>>;

/** Distance in metres between two points (haversine). */
export function distanceM(
  a: { readonly lat: number; readonly lng: number },
  b: { readonly lat: number; readonly lng: number },
): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}
