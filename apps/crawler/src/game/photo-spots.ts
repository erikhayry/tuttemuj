/**
 * Photo spots with the fallback precision `place`: an image whose page facts name one place only,
 * and that place is located, stands at that place's point ("the photo shows this place", not
 * "stand here").
 */
import {
  type FrontierEntry,
  type ImageClassification,
  isShowableImage,
  type PageExtraction,
  type PhotoSpot,
} from "@tuttemuj/schema";
import { type PlaceLookup, stableId } from "./shared.ts";

export type PhotoSpotStats = {
  facts: number;
  onePlace: number;
  imageFound: number;
  showable: number;
  spots: number;
};

/**
 * `ImageFact.image` is the `[bild n]` marker, and marker n is `images[n-1]` of the page's frontier
 * entry (`markImages` in src/images/find.ts). The numbering is trusted only while the frontier entry
 * has the same `contentHash` as the page file: a re-crawled, changed page may list other images.
 * Only images Jev calls showable (`isShowableImage`, the rule of "Visa gamla bilder") are used.
 */
export function photoSpots(
  pages: readonly PageExtraction[],
  lookup: PlaceLookup,
  frontier: readonly FrontierEntry[],
  classes: readonly ImageClassification[],
): { spots: PhotoSpot[]; stats: PhotoSpotStats } {
  const entryOf = new Map(frontier.map((e) => [e.url as string, e]));
  const classOf = new Map(classes.map((c) => [c.url as string, c]));
  const stats: PhotoSpotStats = { facts: 0, onePlace: 0, imageFound: 0, showable: 0, spots: 0 };
  const byImage = new Map<string, PhotoSpot>();

  // Pages in URL order, so the first page wins when one image is on several pages.
  for (const page of [...pages].sort((a, b) => a.sourceUrl.localeCompare(b.sourceUrl))) {
    const entry = entryOf.get(page.sourceUrl);
    const sameContent = entry?.contentHash === page.contentHash;
    for (const fact of page.images ?? []) {
      stats.facts++;
      // Every place the fact names must be that one located place: a photo of "Alören and
      // Frillholmen" (the second without a point) may show the other one.
      const perName = fact.places.map((name) => lookup.idsFor(page, name));
      const ids = [...new Set(perName.flat())];
      const onlyOne = ids.length === 1 && perName.every((p) => p.length === 1);
      const place = onlyOne ? lookup.located.get(ids[0] as string) : undefined;
      if (!place) continue;
      stats.onePlace++;
      const image = sameContent ? entry?.images?.[fact.image - 1] : undefined;
      if (!image) continue;
      stats.imageFound++;
      const c = classOf.get(image.url);
      if (!c || !isShowableImage(c)) continue;
      stats.showable++;
      if (byImage.has(image.url)) continue;
      byImage.set(image.url, {
        id: stableId("photo-spot", image.url, place.id),
        imageUrl: image.url,
        pageUrl: page.sourceUrl,
        placeId: place.id,
        ...(fact.year !== undefined ? { year: fact.year } : {}),
        spot: place.location,
        precision: "place",
      });
    }
  }
  const spots = [...byImage.values()].sort(
    (a, b) => a.placeId.localeCompare(b.placeId) || a.id.localeCompare(b.id),
  );
  stats.spots = spots.length;
  return { spots, stats };
}
