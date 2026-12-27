import type { ImageScene } from "./image-scene.ts";

/**
 * A page year this far from the decade we saw in the picture is not the photo's year (#358): it is
 * most often the year of the article that reprints an old photo (or a new one in an old story).
 */
export const ERA_CLASH_YEARS = 30;

/** The photo's year, and whether it is only a decade ("ca 1900-talet"). */
export type ImageYear = { readonly year: number; readonly circa: boolean };

/**
 * Does the page's year for an image clash with the era we described for it? A colourised copy is
 * never a clash: its colour is new and the page year is the old photo's (images-describe skill).
 */
export const eraClashes = (
  factYear: number | undefined,
  scene: Pick<ImageScene, "era" | "colourised"> | undefined,
): boolean =>
  factYear !== undefined &&
  scene?.era !== undefined &&
  !scene.colourised &&
  Math.abs(factYear - scene.era.decade) >= ERA_CLASH_YEARS;

/**
 * The year to show for an image: the page's year for it, unless it clashes with the described era;
 * then, or when the page gives none, the era's decade (circa). Never a year neither source states.
 */
export const imageYear = (
  factYear: number | undefined,
  scene: Pick<ImageScene, "era" | "colourised"> | undefined,
): ImageYear | undefined => {
  if (factYear !== undefined && !eraClashes(factYear, scene))
    return { year: factYear, circa: false };
  const decade = scene?.era?.decade;
  return decade === undefined ? undefined : { year: decade, circa: true };
};
