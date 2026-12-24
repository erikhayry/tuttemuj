// Joins OSM footprints to MML footprints by overlap and picks storeys (rule in docs/3d-world.md).
import type { BuildingHeight } from "@tuttemuj/schema";
import { bounds, intersectionArea, type Ring, ringArea } from "./geometry.ts";
import type { MmlBuilding } from "./mml.ts";

/** An MML footprint must cover at least this share of the OSM footprint to count. */
export const MIN_OVERLAP = 0.3;

const SMALL = new Set(["shed", "garage", "garages", "carport", "hut", "roof", "sauna", "barn"]);
const TALL_DEFAULT: Record<string, number> = { apartments: 3, church: 3 };

/** MML uses that are one storey even in the "1–2" class: 3 holiday, 6 other (sheds, saunas). */
const ONE_STOREY_USES = new Set([3, 6]);

const defaultStoreys = (osmBuilding: string): number =>
  SMALL.has(osmBuilding) ? 1 : (TALL_DEFAULT[osmBuilding] ?? 2);

const mmlStoreys = (code: number, use: number, osmBuilding: string): number => {
  if (code === 2) return 3;
  return SMALL.has(osmBuilding) || ONE_STOREY_USES.has(use) ? 1 : 2;
};

export interface OsmFootprint {
  id: number;
  building: string;
  ring: Ring;
}

const boxesTouch = (a: number[], b: number[]): boolean =>
  (a[0] as number) <= (b[2] as number) &&
  (b[0] as number) <= (a[2] as number) &&
  (a[1] as number) <= (b[3] as number) &&
  (b[1] as number) <= (a[3] as number);

export const matchBuilding = (
  osm: OsmFootprint,
  mml: ReadonlyArray<MmlBuilding & { box: number[] }>,
): BuildingHeight => {
  const area = ringArea(osm.ring);
  const box = bounds(osm.ring);
  let best: MmlBuilding | undefined;
  let bestOverlap = 0;
  for (const m of mml) {
    if (!boxesTouch(box, m.box)) continue;
    const share = area > 0 ? intersectionArea(osm.ring, m.ring) / area : 0;
    if (share > bestOverlap) {
      bestOverlap = share;
      best = m;
    }
  }
  const overlap = Math.min(1, Math.round(bestOverlap * 100) / 100);
  const base = { osmWayId: osm.id, osmBuilding: osm.building, overlap };
  if (!best || bestOverlap < MIN_OVERLAP || best.storeyCode === 0) {
    return { ...base, storeys: defaultStoreys(osm.building), source: "default" };
  }
  return {
    ...base,
    storeys: mmlStoreys(best.storeyCode, best.use, osm.building),
    source: "mml",
    mmlGid: best.gid,
    mmlStoreyClass: best.storeyCode === 2 ? "3+" : "1-2",
    mmlUse: best.use,
  };
};
