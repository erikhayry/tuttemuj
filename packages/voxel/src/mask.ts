// A 2D yes/no grid of the cells a footprint covers, plus the measurements roofs need.
import { inside } from "./project.ts";

export class Mask {
  readonly cells: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.cells = new Uint8Array(w * h);
  }
  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.cells[y * this.w + x] === 1;
  }
  set(x: number, y: number): void {
    this.cells[y * this.w + x] = 1;
  }
  /** A covered cell with an uncovered neighbour on the x side, the y side, or both. */
  edge(x: number, y: number): { readonly x: boolean; readonly y: boolean } {
    return {
      x: !this.has(x - 1, y) || !this.has(x + 1, y),
      y: !this.has(x, y - 1) || !this.has(x, y + 1),
    };
  }
}

/** Cover each cell whose centre lies inside the polygon (local voxel units). */
export const rasterize = (
  poly: ReadonlyArray<readonly [number, number]>,
  w: number,
  h: number,
): Mask => {
  const mask = new Mask(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (inside(x + 0.5, y + 0.5, poly)) mask.set(x, y);
  return mask;
};

/** Grow the mask by `n` cells in every direction (the roof's overhang). */
export const dilate = (mask: Mask, n: number): Mask => {
  const out = new Mask(mask.w, mask.h);
  for (let y = 0; y < mask.h; y++)
    for (let x = 0; x < mask.w; x++)
      for (let dy = -n; dy <= n && !out.has(x, y); dy++)
        for (let dx = -n; dx <= n; dx++)
          if (mask.has(x + dx, y + dy)) {
            out.set(x, y);
            break;
          }
  return out;
};

/** For one cell: distance to the nearest edge along x and along y, and the width of the run it is in. */
export interface Runs {
  readonly distX: number;
  readonly runX: number;
  readonly distY: number;
  readonly runY: number;
}

export const runs = (mask: Mask, x: number, y: number): Runs => {
  const walk = (dx: number, dy: number): number => {
    let n = 0;
    while (mask.has(x + dx * (n + 1), y + dy * (n + 1))) n++;
    return n;
  };
  const l = walk(-1, 0);
  const r = walk(1, 0);
  const d = walk(0, -1);
  const u = walk(0, 1);
  return { distX: Math.min(l, r), runX: l + r + 1, distY: Math.min(d, u), runY: d + u + 1 };
};

/**
 * Chebyshev distance (in cells) from each covered cell to the nearest seed cell.
 * By default the seeds are all border cells (a covered cell next to an uncovered one); pass `seed`
 * to start only from some of them, e.g. only the eave walls of a gable roof.
 */
export const distanceField = (
  mask: Mask,
  seed: (x: number, y: number) => boolean = () => true,
): Int32Array => {
  const dist = new Int32Array(mask.w * mask.h).fill(-1);
  let frontier: Array<[number, number]> = [];
  for (let y = 0; y < mask.h; y++)
    for (let x = 0; x < mask.w; x++) {
      if (!mask.has(x, y)) continue;
      let border = false;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if (!mask.has(x + dx, y + dy)) border = true;
      if (border && seed(x, y)) {
        dist[y * mask.w + x] = 0;
        frontier.push([x, y]);
      }
    }
  for (let level = 1; frontier.length > 0; level++) {
    const next: Array<[number, number]> = [];
    for (const [x, y] of frontier)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (mask.has(nx, ny) && dist[ny * mask.w + nx] === -1) {
            dist[ny * mask.w + nx] = level;
            next.push([nx, ny]);
          }
        }
    frontier = next;
  }
  return dist;
};
