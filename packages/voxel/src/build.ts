// Spec → voxel grid. The steps: project the OSM outline to local voxels, fill the footprint,
// grow it for the overhang, work out the roof, then paint walls, roof, parts and tower.
import type { VoxelModelSpec } from "@tuttemuj/schema";
import { paintBridge } from "./bridge.ts";
import { Grid } from "./grid.ts";
import { dilate, Mask, rasterize } from "./mask.ts";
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

type Point = readonly [number, number];

/** The four corners of a rectangle along a → b, `width` cells across. */
const wingCorners = (a: Point, b: Point, width: number): ReadonlyArray<Point> => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  // A unit vector at right angles to the wing, scaled to half its width.
  const nx = (-(b[1] - a[1]) / len) * (width / 2);
  const ny = ((b[0] - a[0]) / len) * (width / 2);
  return [
    [a[0] + nx, a[1] + ny],
    [b[0] + nx, b[1] + ny],
    [b[0] - nx, b[1] - ny],
    [a[0] - nx, a[1] - ny],
  ];
};

export const build = (spec: VoxelModelSpec): Built => {
  const vs = spec.voxelSize;
  const frame = makeFrame(spec.footprint.polygon);
  const toCells = (p: { lat: number; lng: number }) => {
    const [x, y] = frame.toLocal(p);
    return [x / vs, y / vs] as const;
  };
  // The plan: the OSM polygon, or (when the spec gives wings) one rectangle per wing.
  const plans = spec.footprint.wings
    ? spec.footprint.wings.map((wing) =>
        wingCorners(toCells(wing.from), toCells(wing.to), wing.width / vs),
      )
    : [spec.footprint.polygon.map(toCells)];
  const poly = plans.flat();
  const towers = (spec.towers ?? []).map((t) => ({
    t,
    at: toCells(t.center),
    half: t.size / vs / 2,
  }));

  const overhang = Math.round((spec.roof.overhang ?? 0) / vs);
  const margin = overhang + 1;
  // `flatMap` returns 0, 1 or 2 values per item: here both sides of every tower.
  const xs = poly
    .map((p) => p[0])
    .concat(towers.flatMap((o) => [o.at[0] - o.half, o.at[0] + o.half]));
  const ys = poly
    .map((p) => p[1])
    .concat(towers.flatMap((o) => [o.at[1] - o.half, o.at[1] + o.half]));
  const minX = Math.floor(Math.min(...xs)) - margin;
  const minY = Math.floor(Math.min(...ys)) - margin;
  const w = Math.ceil(Math.max(...xs)) - minX + margin;
  const d = Math.ceil(Math.max(...ys)) - minY + margin;
  const base = new Mask(w, d);
  for (const plan of plans) {
    const part = rasterize(
      plan.map(([x, y]) => [x - minX, y - minY] as const),
      w,
      d,
    );
    for (let i = 0; i < part.cells.length; i++) if (part.cells[i] === 1) base.cells[i] = 1;
  }
  if (spec.shape === "bridge") {
    if (!spec.bridge) throw new Error(`${spec.slug}: shape "bridge" needs a "bridge" field`);
    const h = Math.round((spec.bridge.deck + spec.bridge.railing) / vs) + 2;
    const grid = new Grid(w, d, h);
    paintBridge(grid, base, spec.bridge, vs, spec.palette);
    return { grid, frame, originCell: [-minX, -minY] };
  }
  const roofMask = dilate(base, overhang);
  const heights = roofHeights(roofMask, spec.roof);
  const floor = Math.round(spec.floorHeight / vs);
  const wallTop = spec.floors * floor;
  const maxRise = Math.max(0, ...heights.map((c) => c?.rise ?? 0));
  const towerTop = Math.max(
    0,
    ...towers.map((o) => Math.round((o.t.height + o.t.spire + 1) / vs) + 1),
  );
  const h = Math.max(wallTop + maxRise + Math.round(3 / vs), towerTop);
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
  for (const { t, at, half } of towers)
    paintTower(
      grid,
      {
        cx: at[0] - minX,
        cy: at[1] - minY,
        half,
        top: Math.round(t.height / vs),
        spire: Math.round(t.spire / vs),
        vs,
      },
      spec.palette,
    );
  return { grid, frame, originCell: [-minX, -minY] };
};
