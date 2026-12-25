// The old photos taken at each named viewpoint (#221): the image scenes whose camera matches it.
import {
  type BadgePhoto,
  type ImageClassification,
  type ImageReview,
  type ImageScene,
  isShowableImage,
  type Viewpoint,
} from "@tuttemuj/schema";
import { viewpointOf } from "../gems/viewpoint.ts";

/** Drawings, maps and documents are not photos taken on the spot. */
const PHOTO_KINDS = new Set(["photo", "postcard", "portrait"]);
/** A picture from this decade on is not an "old photo". One with no known decade counts as old. */
const FIRST_NEW_DECADE = 2000;

/** viewpoint id → its photos, oldest known decade first, undated last. */
export type ViewpointPhotos = ReadonlyMap<string, readonly BadgePhoto[]>;

export function viewpointPhotos(input: {
  viewpoints: readonly Viewpoint[];
  scenes: readonly ImageScene[];
  imageClasses: readonly ImageClassification[];
  imageReviews: readonly ImageReview[];
  /** Pages about something sensitive (#210). */
  skippedPages: ReadonlySet<string>;
}): ViewpointPhotos {
  const classOf = new Map(input.imageClasses.map((c) => [c.url as string, c]));
  const reviewOf = new Map(input.imageReviews.map((r) => [r.url as string, r]));
  const found = new Map<string, ImageScene[]>();
  for (const scene of input.scenes) {
    const { camera, kind, era, url, pageUrl } = scene;
    if (!camera || !PHOTO_KINDS.has(kind) || input.skippedPages.has(pageUrl)) continue;
    if (era && era.decade >= FIRST_NEW_DECADE) continue;
    // The same rule the app uses to decide which images it may show.
    const c = classOf.get(url);
    if (!c || !isShowableImage(c, reviewOf.get(url))) continue;
    const id = viewpointOf(input.viewpoints, camera)?.id;
    if (id) found.set(id, [...(found.get(id) ?? []), scene]);
  }
  const age = (s: ImageScene) => s.era?.decade ?? 9999;
  return new Map(
    [...found].map(([id, scenes]) => [
      id,
      scenes
        .sort((a, b) => age(a) - age(b) || a.url.localeCompare(b.url))
        .map((s) => ({ sourceUrl: s.pageUrl, imageUrl: s.url })),
    ]),
  );
}
