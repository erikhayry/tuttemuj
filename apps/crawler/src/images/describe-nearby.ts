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

/**
 * Tall landmarks within 1.5 km of `centre` or of any of `alsoNear` (#370), nearest to `centre`
 * first, `metres` measured from `centre`. Used when `centre` is only the page's anchor (#365): a list
 * page's first place can lie far out of town (alven18.jpg: Alön, 8 km) while other page places sit
 * by the church, so klockstapeln never showed up although it is in the picture.
 */
export const tallLandmarksNearAny = (
  entries: readonly GazetteerEntry[],
  centre: GeoPoint,
  alsoNear: readonly GeoPoint[],
): LocatedPlace[] => {
  const names = new Set(
    [centre, ...alsoNear].flatMap((p) => tallLandmarksNear(entries, p).map((l) => l.name)),
  );
  return nearbyPlaces(
    entries.filter((e) => names.has(e.name)),
    centre,
    Number.POSITIVE_INFINITY,
    TALL_LANDMARKS.length,
  );
};

/** Page places that lie within this many metres of their centroid are one area (#365). */
const ONE_AREA = 400;

/**
 * Where `nearby` is measured from when the image's facts name no located place (#365): the page's
 * located places. When they all lie within 400 m of their centroid, the centroid (one area, the
 * photo is likely among them); else the first one, the place the page names first. Undefined when
 * the page has no located place.
 */
export function pageAnchor(points: readonly GeoPoint[]): GeoPoint | undefined {
  const [first] = points;
  if (!first) return undefined;
  const centre = {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
  return points.every((p) => metresBetween(centre, p) <= ONE_AREA)
    ? centre
    : { lat: first.lat, lng: first.lng };
}
