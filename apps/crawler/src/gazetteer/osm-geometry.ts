// Distance from a point to a building footprint, in metres. The town is small, so a flat
// (equirectangular) projection around the point is exact enough.
import type { GeoPoint } from "@tuttemuj/schema";
import type { OsmElement, Point } from "./osm-buildings.ts";

const M_PER_DEG = 111_320;

/** The footprint's outlines: one for a way, one per member way for a relation. */
const lines = (e: OsmElement): readonly (readonly Point[])[] =>
  e.geometry ? [e.geometry] : (e.members ?? []).flatMap((m) => (m.geometry ? [m.geometry] : []));

/** 0 when the point is inside the footprint, else metres to its nearest edge. */
export function distanceToBuilding(at: GeoPoint, building: OsmElement): number {
  const kx = M_PER_DEG * Math.cos((at.lat * Math.PI) / 180);
  let inside = false;
  let best = Number.POSITIVE_INFINITY;
  for (const line of lines(building)) {
    // Project so that the place's point is the origin.
    const xy = line.map((p) => [(p.lon - at.lng) * kx, (p.lat - at.lat) * M_PER_DEG] as const);
    for (let i = 1; i < xy.length; i++) {
      const [ax, ay] = xy[i - 1] as readonly [number, number];
      const [bx, by] = xy[i] as readonly [number, number];
      // Even-odd ray cast along +x. Counting every segment of every ring also handles a
      // relation whose outline is split over several ways, and its holes.
      if (ay > 0 !== by > 0 && ax + ((bx - ax) * -ay) / (by - ay) > 0) inside = !inside;
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return inside ? 0 : best;
}
