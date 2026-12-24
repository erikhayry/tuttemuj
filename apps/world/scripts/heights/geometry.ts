// Footprint geometry in EPSG:3067 (TM35FIN) metres, so areas are real square metres.
import polygonClipping from "polygon-clipping";
import proj4 from "proj4";

export type Ring = ReadonlyArray<readonly [number, number]>;

const TM35FIN = "+proj=utm +zone=35 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs";

/** WGS84 lon/lat → EPSG:3067 easting/northing. */
export const toTm35 = (lon: number, lat: number): [number, number] => {
  const [e, n] = proj4("WGS84", TM35FIN, [lon, lat]);
  return [e as number, n as number];
};

/** Shoelace area of one ring (m²). */
export const ringArea = (ring: Ring): number => {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i] as readonly [number, number];
    const [x2, y2] = ring[(i + 1) % ring.length] as readonly [number, number];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
};

const toPair = (ring: Ring): [number, number][] => ring.map(([x, y]) => [x, y]);

/** Area (m²) where two footprints overlap. */
export const intersectionArea = (a: Ring, b: Ring): number => {
  const parts = polygonClipping.intersection([toPair(a)], [toPair(b)]);
  let area = 0;
  for (const poly of parts) {
    const [outer, ...holes] = poly;
    if (outer) area += ringArea(outer);
    for (const h of holes) area -= ringArea(h);
  }
  return area;
};

/** [minX, minY, maxX, maxY]. */
export const bounds = (ring: Ring): [number, number, number, number] => {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
