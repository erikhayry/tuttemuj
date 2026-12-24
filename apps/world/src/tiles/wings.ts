import type { Grid } from "../grid.ts";

/** A rectangle in metres: [west, south, east, north]. */
export type Box = [number, number, number, number];
type Rect = { x: number; y: number; w: number; h: number };

/**
 * Splits every building into rectangular wings (#165), so an L- or T-shaped house gets
 * one roof per wing, each with its own ridge. Returns the wing box of every building cell.
 */
export const wingBoxes = (grid: Grid) => {
  const { width, height, cellSize, buildingCells } = grid;
  const cellsOf = new Map<number, number[]>();
  for (let i = 0; i < width * height; i++) {
    const b = buildingCells[i] ?? 0;
    if (b === 0) continue;
    const list = cellsOf.get(b);
    if (list) list.push(i);
    else cellsOf.set(b, [i]);
  }
  const boxOf = new Map<number, Box>();
  for (const cells of cellsOf.values()) {
    const xs = cells.map((i) => i % width);
    const ys = cells.map((i) => Math.floor(i / width));
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const w = Math.max(...xs) - x0 + 1;
    const h = Math.max(...ys) - y0 + 1;
    const mask = new Uint8Array(w * h);
    cells.forEach((_, k) => {
      mask[((ys[k] ?? 0) - y0) * w + ((xs[k] ?? 0) - x0)] = 1;
    });
    // Try rows first and columns first; keep whichever needs fewer wings.
    const byRows = cover(mask, w, h);
    const byCols = cover(transposeMask(mask, w, h), h, w).map(
      (r): Rect => ({ x: r.y, y: r.x, w: r.h, h: r.w }),
    );
    for (const r of byCols.length < byRows.length ? byCols : byRows) {
      const box: Box = [
        (x0 + r.x) * cellSize,
        (y0 + r.y) * cellSize,
        (x0 + r.x + r.w) * cellSize,
        (y0 + r.y + r.h) * cellSize,
      ];
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++) boxOf.set((y0 + y) * width + x0 + x, box);
    }
  }
  return boxOf;
};

/**
 * Greedy cover: from the first free cell, run east as far as it goes, then grow north
 * while the whole run is free. Not optimal, but cheap and good enough for houses.
 */
const cover = (mask: Uint8Array, w: number, h: number): Rect[] => {
  const free = Uint8Array.from(mask);
  const at = (x: number, y: number) => free[y * w + x] === 1;
  const rects: Rect[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      let rw = 1;
      while (x + rw < w && at(x + rw, y)) rw++;
      let rh = 1;
      const rowFree = (yy: number) => {
        for (let k = 0; k < rw; k++) if (!at(x + k, yy)) return false;
        return true;
      };
      while (y + rh < h && rowFree(y + rh)) rh++;
      for (let yy = y; yy < y + rh; yy++) free.fill(0, yy * w + x, yy * w + x + rw);
      rects.push({ x, y, w: rw, h: rh });
    }
  return rects;
};

const transposeMask = (mask: Uint8Array, w: number, h: number) => {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + y] = mask[y * w + x] ?? 0;
  return out;
};
