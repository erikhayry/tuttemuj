// Turn lat/lng into a flat, local metre grid for one building.
// The grid is rotated so the footprint's longest wall runs along x: voxels then line up with the walls
// instead of making stairs along every edge. The rotation is kept so the world can turn the model back.
import type { GeoPoint } from "@tuttemuj/schema";

const METRES_PER_DEGREE = 111_320;

export interface Frame {
  /** Lat/lng of the local origin (the footprint's centroid). */
  readonly origin: GeoPoint;
  /** Radians the model was turned to align its longest wall with x. Turn by -angle to place it. */
  readonly angle: number;
  readonly toLocal: (p: GeoPoint) => readonly [number, number];
}

export const makeFrame = (polygon: ReadonlyArray<GeoPoint>): Frame => {
  const ring = polygon.slice(0, -1);
  const origin = {
    lat: ring.reduce((s, p) => s + p.lat, 0) / ring.length,
    lng: ring.reduce((s, p) => s + p.lng, 0) / ring.length,
  };
  const cos = Math.cos((origin.lat * Math.PI) / 180);
  // East and north in metres from the origin.
  const en = (p: GeoPoint): [number, number] => [
    (p.lng - origin.lng) * METRES_PER_DEGREE * cos,
    (p.lat - origin.lat) * METRES_PER_DEGREE,
  ];
  let angle = 0;
  let longest = 0;
  for (let i = 0; i + 1 < polygon.length; i++) {
    const [ax, ay] = en(polygon[i] as GeoPoint);
    const [bx, by] = en(polygon[i + 1] as GeoPoint);
    const length = Math.hypot(bx - ax, by - ay);
    if (length > longest) {
      longest = length;
      angle = Math.atan2(by - ay, bx - ax);
    }
  }
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  return {
    origin,
    angle,
    toLocal: (p) => {
      const [x, y] = en(p);
      return [x * c - y * s, x * s + y * c];
    },
  };
};

/** Even-odd test: is the point inside the polygon? */
export const inside = (
  x: number,
  y: number,
  poly: ReadonlyArray<readonly [number, number]>,
): boolean => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as readonly [number, number];
    const [xj, yj] = poly[j] as readonly [number, number];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
