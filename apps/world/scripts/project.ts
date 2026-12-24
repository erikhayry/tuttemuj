import type { WorldBbox } from "@tuttemuj/schema";

/**
 * Local equirectangular projection: metres east (x) and north (y) of the bbox's south-west
 * corner. Accurate enough over 2 km (docs/3d-world.md, section 3).
 */
export const projector = (bbox: WorldBbox) => {
  const lat0 = ((bbox.south + bbox.north) / 2) * (Math.PI / 180);
  const mPerLng = 111_320 * Math.cos(lat0);
  const mPerLat = 110_540;
  return {
    toXY: (lat: number, lng: number): [number, number] => [
      (lng - bbox.west) * mPerLng,
      (lat - bbox.south) * mPerLat,
    ],
    widthM: (bbox.east - bbox.west) * mPerLng,
    heightM: (bbox.north - bbox.south) * mPerLat,
  };
};
