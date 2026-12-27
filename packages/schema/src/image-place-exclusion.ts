import { Schema } from "effect";
import type { PageExtraction } from "./entities.ts";
import { SourceUrl } from "./source.ts";

/**
 * An image-level exclusion (data/sources/image-place-exclusions.json, #382): the page's image fact
 * names `place`, but this image does not show it (another town, a different house). Only the
 * image→place link goes; the page keeps its own link to the place. Unlike place-exclusions.json,
 * which removes a place from a whole page.
 */
export const ImagePlaceExclusion = Schema.Struct({
  /** The large image, as in the frontier's `images`. Covers every page that shows it. */
  imageUrl: SourceUrl,
  /** The place name as the page's image fact writes it (case is ignored). */
  place: Schema.NonEmptyString,
  /** Our own short words on why, in English. */
  reason: Schema.NonEmptyString,
  /** Where a describe batch reported it (a GitHub comment URL). */
  reportedIn: Schema.String.check(Schema.isPattern(/^https:\/\/github\.com\/\S+$/)),
});
export type ImagePlaceExclusion = typeof ImagePlaceExclusion.Type;

const key = (imageUrl: string, place: string) => `${imageUrl}\n${place.trim().toLowerCase()}`;

/** A lookup: does this exclusion list unlink `place` from the image at `imageUrl`? */
export const imagePlaceExcluded = (
  exclusions: readonly ImagePlaceExclusion[],
): ((imageUrl: string, place: string) => boolean) => {
  const keys = new Set(exclusions.map((x) => key(x.imageUrl, x.place)));
  return (imageUrl, place) => keys.has(key(imageUrl, place));
};

/** The frontier fields the filter needs: a page's large images, in `[bild n]` order. */
type PageImages = { readonly url: string; readonly images?: readonly { readonly url: string }[] };

/**
 * The pages with excluded names taken out of their image facts' `places` (`ImageFact.image` is the
 * image's position in the frontier entry plus one). `page.places` is left as it is, so the page's
 * own place links stay. Apply it right after reading data/pages, before image facts become
 * image→place links (loader rows, badges, gems, entities, describe-next).
 */
export const withoutExcludedImagePlaces = <P extends PageExtraction>(
  pages: readonly P[],
  frontier: readonly PageImages[],
  exclusions: readonly ImagePlaceExclusion[],
): P[] => {
  if (exclusions.length === 0) return [...pages];
  const excluded = imagePlaceExcluded(exclusions);
  const imagesOf = new Map(frontier.map((e) => [e.url, e.images ?? []]));
  return pages.map((page) => {
    const urls = imagesOf.get(page.sourceUrl);
    if (!urls || !page.images?.length) return page;
    const images = page.images.map((fact) => {
      const url = urls[fact.image - 1]?.url;
      if (url === undefined) return fact;
      const places = fact.places.filter((name) => !excluded(url, name));
      return places.length === fact.places.length ? fact : { ...fact, places };
    });
    return { ...page, images };
  });
};
