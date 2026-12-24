// Reads buildings (`Rakennus`) from an MML Topographic Database GML sheet
// (kartat.kapsi.fi mirror, EPSG:3067). Plain regex over the file: the format is regular,
// one sheet is ~30 MB, and this avoids installing GDAL or an XML library.
import { readFileSync } from "node:fs";
import type { Ring } from "./geometry.ts";

export interface MmlBuilding {
  gid: string;
  /** `kerrosluku`: 0 undefined, 1 = 1–2 storeys, 2 = 3 or more. */
  storeyCode: number;
  /** `kayttotarkoitus` use class. */
  use: number;
  /** Outer ring in EPSG:3067 metres. */
  ring: Ring;
}

/** [minE, minN, maxE, maxN] in EPSG:3067. */
export type MetricBox = readonly [number, number, number, number];

const tag = (block: string, name: string): string | undefined =>
  block.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];

/** Parses `x y z x y z …` into a 2D ring. */
const parseRing = (posList: string): Ring => {
  const n = posList.trim().split(/\s+/).map(Number);
  const ring: [number, number][] = [];
  for (let i = 0; i + 1 < n.length; i += 3) ring.push([n[i] as number, n[i + 1] as number]);
  return ring;
};

const inBox = (ring: Ring, box: MetricBox): boolean =>
  ring.some(([e, n]) => e >= box[0] && e <= box[2] && n >= box[1] && n <= box[3]);

export const readMmlBuildings = (file: string, box: MetricBox): MmlBuilding[] => {
  const xml = readFileSync(file, "utf8");
  const out: MmlBuilding[] = [];
  for (const m of xml.matchAll(/<Rakennus gid="(\d+)"[\s\S]*?<\/Rakennus>/g)) {
    const block = m[0];
    const exterior = block.match(/<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]*)</);
    if (!exterior?.[1]) continue;
    const ring = parseRing(exterior[1]);
    if (ring.length < 3 || !inBox(ring, box)) continue;
    out.push({
      gid: m[1] as string,
      storeyCode: Number(tag(block, "kerrosluku") ?? 0),
      use: Number(tag(block, "kayttotarkoitus") ?? 0),
      ring,
    });
  }
  return out;
};
