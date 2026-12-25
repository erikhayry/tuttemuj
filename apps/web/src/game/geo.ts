import type { Spot } from "../api/services/Api.ts";

// Distances are checked on the phone, against the points in the game files, so the position never
// leaves the device (docs/gamification.md, "Rules it keeps").

/** You "visited" a place when you stood this close to it. */
export const VISIT_RADIUS_M = 50;

/** You stood where the photographer stood when this close to a camera point. */
export const CAMERA_SPOT_RADIUS_M = 20;

const EARTH_RADIUS_M = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Metres between two points (haversine). Exact enough for a few hundred metres in one town. */
export const distanceM = (a: Spot, b: Spot): number => {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
};
