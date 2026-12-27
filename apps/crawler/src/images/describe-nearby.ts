/**
 * Places near a point for `images:describe-next` (#343, split from describe-candidates.ts): the
 * located gazetteer places and tall landmarks a camera point is checked against.
 */
import type { GazetteerEntry, GeoPoint } from "@tuttemuj/schema";
import type { LocatedPlace } from "./describe-candidates.ts";

/** Rough metres between two points: fine at Nykarleby's latitude for a few kilometres. */
export const metresBetween = (a: GeoPoint, b: GeoPoint): number => {
  const dLat = (b.lat - a.lat) * 111_320;
  const dLng = (b.lng - a.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.round(Math.hypot(dLat, dLng));
};

/** Located gazetteer places within `radius` metres of a point, nearest first. */
export function nearbyPlaces(
  entries: readonly GazetteerEntry[],
  at: GeoPoint,
  radius = 400,
  max = 15,
): LocatedPlace[] {
  return entries
    .flatMap((e) => {
      if (!e.location || e.kind === "address") return [];
      const metres = metresBetween(at, e.location);
      return metres <= radius ? [{ name: e.name, ...e.location, metres }] : [];
    })
    .sort((a, b) => (a.metres ?? 0) - (b.metres ?? 0))
    .slice(0, max);
}

/**
 * Tall landmarks seen from far across town (#282). `--brief` adds them to `nearby` on top of the
 * closest places, so a camera point is not blocked when Storbron or the water tower is in view but
 * more than 8 places away. Gazetteer names.
 */
export const TALL_LANDMARKS = ["storbron", "vattentornet", "kyrkan", "klockstapeln", "normen"];

/** Located tall landmarks within `radius` metres of a point, nearest first. */
export const tallLandmarksNear = (
  entries: readonly GazetteerEntry[],
  at: GeoPoint,
  radius = 1500,
): LocatedPlace[] =>
  nearbyPlaces(
    entries.filter((e) => TALL_LANDMARKS.includes(e.name)),
    at,
    radius,
    TALL_LANDMARKS.length,
  );
