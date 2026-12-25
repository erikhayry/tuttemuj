// Which named viewpoint (#219) a camera point belongs to, if any: close enough and facing the same way.
import type { ImageCamera, Viewpoint } from "@tuttemuj/schema";

const M_PER_DEG_LAT = 111_320;

/** Metres between two points; flat-earth is fine at town scale. */
function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dy = (a.lat - b.lat) * M_PER_DEG_LAT;
  const dx = (a.lng - b.lng) * M_PER_DEG_LAT * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

/** Smallest angle between two compass bearings, 0–180. */
const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The nearest viewpoint that matches the camera, or undefined (a panorama has no bearing: no match). */
export function viewpointOf(
  viewpoints: readonly Viewpoint[],
  camera: ImageCamera,
): Viewpoint | undefined {
  const { bearing } = camera;
  if (bearing === undefined) return undefined;
  return viewpoints
    .map((v) => ({ v, d: metres(camera.location, v.location) }))
    .filter(({ v, d }) => d <= v.radiusM && turn(bearing, v.bearing) <= v.bearingTolerance)
    .sort((a, b) => a.d - b.d)[0]?.v;
}
