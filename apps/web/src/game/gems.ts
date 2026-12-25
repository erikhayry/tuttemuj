import type { ButtonResult, Progress, WebGem } from "@tuttemuj/schema";
import type { Spot } from "../api/services/Api.ts";
import { distanceM } from "./geo.ts";

// Gems (docs/gamification.md, "How you find one"). Like the badges, every check runs on the phone.

/** Within this distance the button screen says "Det finns en pärla i närheten". */
export const GEM_HINT_RADIUS_M = 200;
/** Within this distance a result that holds a gem shows the "Pärla" ribbon and the gem is found. */
export const GEM_FIND_RADIUS_M = 60;

/** Is there a gem the visitor has not found yet within the hint radius? */
export const gemNearby = (gems: ReadonlyArray<WebGem>, progress: Progress, at: Spot): boolean =>
  gems.some((g) => !(g.id in progress.gemsFound) && distanceM(at, g.point) <= GEM_HINT_RADIUS_M);

/**
 * The gem a result holds, if the visitor stands close enough: same place and same page (and, for
 * a photo gem shown as an old image, the same image).
 */
export const gemOf = (
  gems: ReadonlyArray<WebGem>,
  result: ButtonResult,
  at: Spot,
): WebGem | undefined => {
  if (!("sourceUrl" in result)) return undefined;
  return gems.find(
    (g) =>
      g.placeId === result.placeId &&
      g.sourceUrl === result.sourceUrl &&
      (result.button !== "old-images-from-here" ||
        g.imageUrl === undefined ||
        g.imageUrl === result.imageUrl) &&
      distanceM(at, g.point) <= GEM_FIND_RADIUS_M,
  );
};
