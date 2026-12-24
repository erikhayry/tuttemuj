// Walls, windows, roof and small parts, painted into the grid column by column.
import type { Palette } from "@tuttemuj/schema";
import type { Grid } from "./grid.ts";
import type { Mask } from "./mask.ts";
import { isEave, type RoofCell } from "./roof.ts";

const BRICK = "#6e3a2f";

export interface Body {
  readonly base: Mask;
  readonly roofMask: Mask;
  readonly heights: ReadonlyArray<RoofCell | undefined>;
  /** Wall height in voxels. */
  readonly wallTop: number;
  /** Voxels per floor. */
  readonly floor: number;
  /** Metres per voxel. */
  readonly vs: number;
  readonly gableEnds: boolean;
  readonly palette: Palette;
}

/** Window rows sit in the middle of each floor; columns repeat every ~3 m along the wall. */
const isWindow = (b: Body, along: number, z: number): boolean => {
  const inFloor = z % b.floor;
  const period = Math.max(3, Math.round(3 / b.vs));
  const width = Math.max(1, Math.round(1 / b.vs));
  const lo = Math.round(b.floor * 0.35);
  const hi = Math.max(lo + 1, Math.round(b.floor * 0.8));
  return inFloor >= lo && inFloor < hi && along % period >= period - width;
};

export const paintBody = (g: Grid, b: Body): void => {
  const { base, palette } = b;
  for (let y = 0; y < b.roofMask.h; y++)
    for (let x = 0; x < b.roofMask.w; x++) {
      const cell = b.heights[y * b.roofMask.w + x];
      if (cell === undefined) continue;
      const top = b.wallTop + cell.rise;
      if (!base.has(x, y)) {
        // Overhang: only a thin roof slab, so the eave casts an edge when seen from above.
        g.set(x, y, top, palette.roof);
        g.set(x, y, top - 1, palette.roof);
        continue;
      }
      const edge = base.edge(x, y);
      const corner = (edge.x && edge.y) || (!edge.x && !edge.y && isDiagonalCorner(base, x, y));
      // A wall that is not an eave is a gable end: the wall colour runs up to the roof.
      const gableEnd = b.gableEnds && (edge.x || edge.y) && !isEave(base, x, y);
      for (let z = 0; z <= top; z++) {
        let color = palette.wall;
        if (z >= b.wallTop) color = gableEnd && z < top ? palette.wall : palette.roof;
        else if (corner || z === b.wallTop - 1) color = palette.trim;
        else if (edge.x !== edge.y && isWindow(b, edge.y ? x : y, z)) color = palette.window;
        g.set(x, y, z, color);
      }
    }
};

const isDiagonalCorner = (m: Mask, x: number, y: number): boolean =>
  !m.has(x - 1, y - 1) || !m.has(x + 1, y - 1) || !m.has(x - 1, y + 1) || !m.has(x + 1, y + 1);

/** A door in the middle of the wall with the lowest y, about 1.5 m wide and 2.2 m tall. */
export const paintDoor = (g: Grid, b: Body): void => {
  let minY = Number.POSITIVE_INFINITY;
  let xs: Array<number> = [];
  for (let y = 0; y < b.base.h && xs.length === 0; y++)
    for (let x = 0; x < b.base.w; x++)
      if (b.base.has(x, y)) {
        minY = y;
        xs.push(x);
      }
  if (xs.length === 0) return;
  xs = xs.sort((a, c) => a - c);
  const mid = xs[Math.floor(xs.length / 2)] ?? 0;
  const half = Math.max(1, Math.round(0.75 / b.vs));
  const tall = Math.round(2.2 / b.vs);
  for (let x = mid - half; x < mid + half; x++)
    for (let z = 0; z < tall; z++) if (b.base.has(x, minY)) g.set(x, minY, z, b.palette.door);
};

/** A brick chimney through the ridge, near the middle of the building. */
export const paintChimney = (g: Grid, b: Body): void => {
  let best = { x: 0, y: 0, rise: -1 };
  const cx = b.base.w / 2;
  const cy = b.base.h / 2;
  for (let y = 0; y < b.base.h; y++)
    for (let x = 0; x < b.base.w; x++) {
      const rise = b.heights[y * b.base.w + x]?.rise ?? -1;
      const score = rise - Math.hypot(x - cx, y - cy) * 0.05;
      if (b.base.has(x, y) && score > best.rise) best = { x, y, rise: score };
    }
  const size = Math.max(1, Math.round(0.8 / b.vs));
  const top = b.wallTop + Math.ceil(best.rise) + Math.round(1.2 / b.vs);
  for (let dx = 0; dx < size; dx++)
    for (let dy = 0; dy < size; dy++)
      for (let z = b.wallTop; z <= top; z++) g.set(best.x + dx, best.y + dy, z, BRICK);
};
