// Spec → voxel grid. The steps: project the OSM outline to local voxels, fill the footprint,
// grow it for the overhang, work out the roof, then paint walls, roof, parts and tower.
// Wings with their own height or roof form their own part; parts are painted lowest first, so a
// taller part (the nave) covers where a lower one (the chancel) runs into it.
import type { Roof, VoxelModelSpec } from "@tuttemuj/schema";
import { paintBridge } from "./bridge.ts";
import { Grid } from "./grid.ts";
import { dilate, Mask, rasterize } from "./mask.ts";
import { type Frame, makeFrame } from "./project.ts";
import { roofHeights } from "./roof.ts";
import { paintTower } from "./tower.ts";
import { type Body, paintBody, paintChimney, paintDoor } from "./walls.ts";
import { paintWaterTower } from "./watertower.ts";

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

/** Wings that share a wall height and roof: one mask, one roof, painted together. */
interface Part {
  readonly plans: Array<ReadonlyArray<Point>>;
  readonly wallTop: number;
  readonly roof: Roof;
}

export const build = (spec: VoxelModelSpec): Built => {
  const vs = spec.voxelSize;
  const frame = makeFrame(spec.footprint.polygon);
  const toCells = (p: { lat: number; lng: number }) => {
    const [x, y] = frame.toLocal(p);
    return [x / vs, y / vs] as const;
  };
  const floor = Math.round(spec.floorHeight / vs);
  const wallTop = spec.floors * floor;
  // The plan: the OSM polygon, or (when the spec gives wings) one rectangle per wing, grouped into
  // parts by wall height and roof. A `Map` keyed by a string keeps the groups in first-seen order.
  const parts = new Map<string, Part>();
  const wings = spec.footprint.wings ?? [];
  if (wings.length === 0)
    parts.set("", { plans: [spec.footprint.polygon.map(toCells)], wallTop, roof: spec.roof });
  for (const wing of wings) {
    const top = wing.height === undefined ? wallTop : Math.round(wing.height / vs);
    const roof = wing.roof ?? spec.roof;
    const key = JSON.stringify([top, roof]);
    const part = parts.get(key) ?? { plans: [], wallTop: top, roof };
    part.plans.push(wingCorners(toCells(wing.from), toCells(wing.to), wing.width / vs));
    parts.set(key, part);
  }
  const poly = [...parts.values()].flatMap((part) => part.plans.flat());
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
  const maskOf = (plans: ReadonlyArray<ReadonlyArray<Point>>): Mask => {
    const mask = new Mask(w, d);
    for (const plan of plans) {
      const part = rasterize(
        plan.map(([x, y]) => [x - minX, y - minY] as const),
        w,
        d,
      );
      for (let i = 0; i < part.cells.length; i++) if (part.cells[i] === 1) mask.cells[i] = 1;
    }
    return mask;
  };
  const originCell = [-minX, -minY] as const;
  if (spec.shape === "bridge") {
    if (!spec.bridge) throw new Error(`${spec.slug}: shape "bridge" needs a "bridge" field`);
    const h = Math.round((spec.bridge.deck + spec.bridge.railing) / vs) + 2;
    const grid = new Grid(w, d, h);
    paintBridge(
      grid,
      maskOf([...parts.values()].flatMap((part) => part.plans)),
      spec.bridge,
      vs,
      spec.palette,
    );
    return { grid, frame, originCell };
  }
  if (spec.shape === "waterTower") {
    const t = spec.waterTower;
    if (!t) throw new Error(`${spec.slug}: shape "waterTower" needs a "waterTower" field`);
    const grid = new Grid(w, d, Math.round(t.height / vs) + Math.round(2 / vs));
    paintWaterTower(grid, { cx: -minX, cy: -minY, vs }, t, spec.palette);
    return { grid, frame, originCell };
  }

  // One Body per part: its own mask, overhang and roof heights.
  const bodies: Array<Body> = [...parts.values()].map((part) => {
    const base = maskOf(part.plans);
    const roofMask = dilate(base, Math.round((part.roof.overhang ?? 0) / vs));
    return {
      base,
      roofMask,
      heights: roofHeights(roofMask, part.roof),
      wallTop: part.wallTop,
      // A wing lower than one floor still gets one row of windows.
      floor: Math.min(floor, part.wallTop),
      vs,
      gableEnds: part.roof.kind === "gable" || part.roof.kind === "mansard",
      palette: spec.palette,
    };
  });
  const topOf = (b: Body) => b.wallTop + Math.max(0, ...b.heights.map((c) => c?.rise ?? 0));
  const towerTop = Math.max(
    0,
    ...towers.map((o) => Math.round((o.t.height + o.t.spire + 1) / vs) + 1),
  );
  const h = Math.max(Math.max(...bodies.map(topOf)) + Math.round(3 / vs), towerTop);
  if (w > MAX_SIDE || d > MAX_SIDE || h > MAX_SIDE)
    throw new Error(`${spec.slug}: ${w}×${d}×${h} voxels is over ${MAX_SIDE} per side`);

  const grid = new Grid(w, d, h);
  // Lowest first; `toSorted` returns a sorted copy and leaves `bodies` (spec order) alone.
  for (const body of bodies.toSorted((a, b) => topOf(a) - topOf(b))) paintBody(grid, body);
  // Door and chimney go on the first part: the wings without their own height (or the polygon).
  const main = bodies[0] as Body;
  if (spec.parts.includes("door")) paintDoor(grid, main);
  if (spec.parts.includes("chimney")) paintChimney(grid, main);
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
  return { grid, frame, originCell };
};
