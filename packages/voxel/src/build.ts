// Spec → voxel grid. The steps: project the OSM outline to local voxels, fill the footprint,
// grow it for the overhang, work out the roof, then paint walls, roof, parts and tower.
import type { VoxelModelSpec } from "@tuttemuj/schema";
import { Grid } from "./grid.ts";
import { dilate, rasterize } from "./mask.ts";
import { type Frame, makeFrame } from "./project.ts";
import { roofHeights } from "./roof.ts";
import { paintTower } from "./tower.ts";
import { type Body, paintBody, paintChimney, paintDoor } from "./walls.ts";

/** MagicaVoxel stores each coordinate in one byte. */
const MAX_SIDE = 256;

export interface Built {
  readonly grid: Grid;
  readonly frame: Frame;
  /** Grid cell (x, y) of the frame's origin, so the world can place the model on the map. */
  readonly originCell: readonly [number, number];
}

export const build = (spec: VoxelModelSpec): Built => {
  const vs = spec.voxelSize;
  const frame = makeFrame(spec.footprint.polygon);
  const toCells = (p: { lat: number; lng: number }) => {
    const [x, y] = frame.toLocal(p);
    return [x / vs, y / vs] as const;
  };
  const poly = spec.footprint.polygon.map(toCells);
  const tower = spec.tower;
  const towerAt = tower ? toCells(tower.center) : undefined;
  const towerHalf = tower ? tower.size / vs / 2 : 0;

  const overhang = Math.round((spec.roof.overhang ?? 0) / vs);
  const margin = overhang + 1;
  const xs = poly
    .map((p) => p[0])
    .concat(towerAt ? [towerAt[0] - towerHalf, towerAt[0] + towerHalf] : []);
  const ys = poly
    .map((p) => p[1])
    .concat(towerAt ? [towerAt[1] - towerHalf, towerAt[1] + towerHalf] : []);
  const minX = Math.floor(Math.min(...xs)) - margin;
  const minY = Math.floor(Math.min(...ys)) - margin;
  const w = Math.ceil(Math.max(...xs)) - minX + margin;
  const d = Math.ceil(Math.max(...ys)) - minY + margin;
  const shifted = poly.map(([x, y]) => [x - minX, y - minY] as const);

  const base = rasterize(shifted, w, d);
  const roofMask = dilate(base, overhang);
  const heights = roofHeights(roofMask, spec.roof);
  const floor = Math.round(spec.floorHeight / vs);
  const wallTop = spec.floors * floor;
  const maxRise = Math.max(0, ...heights.map((c) => c?.rise ?? 0));
  const towerTop = tower ? Math.round(tower.height / vs) : 0;
  const spire = tower ? Math.round(tower.spire / vs) : 0;
  const h = Math.max(
    wallTop + maxRise + Math.round(3 / vs),
    towerTop + spire + Math.round(1 / vs) + 1,
  );
  if (w > MAX_SIDE || d > MAX_SIDE || h > MAX_SIDE)
    throw new Error(`${spec.slug}: ${w}×${d}×${h} voxels is over ${MAX_SIDE} per side`);

  const grid = new Grid(w, d, h);
  const body: Body = {
    base,
    roofMask,
    heights,
    wallTop,
    floor,
    vs,
    gableEnds: spec.roof.kind === "gable" || spec.roof.kind === "mansard",
    palette: spec.palette,
  };
  paintBody(grid, body);
  if (spec.parts.includes("door")) paintDoor(grid, body);
  if (spec.parts.includes("chimney")) paintChimney(grid, body);
  if (tower && towerAt)
    paintTower(
      grid,
      { cx: towerAt[0] - minX, cy: towerAt[1] - minY, half: towerHalf, top: towerTop, spire, vs },
      spec.palette,
    );
  return { grid, frame, originCell: [-minX, -minY] };
};
