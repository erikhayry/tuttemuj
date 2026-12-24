import { TILE } from "../../src/tiles/atlas.ts";
import type { Colour } from "../../src/tiles/palette.ts";

/**
 * A tile is 16×16 palette colour names, top row first. Only palette colours can be drawn;
 * "clear" is a see-through pixel (edge tiles use it so the base tile shows through).
 */
export type Pixel = Colour | "clear";
export type Tile = Pixel[];

export const blank = (c: Pixel): Tile => Array.from({ length: TILE * TILE }, () => c);

/** Wraps, so everything drawn across an edge comes back on the other side: tiles stay seamless. */
const wrap = (v: number) => ((v % TILE) + TILE) % TILE;
export const set = (t: Tile, x: number, y: number, c: Pixel) => {
  t[wrap(y) * TILE + wrap(x)] = c;
};
export const get = (t: Tile, x: number, y: number): Pixel => t[wrap(y) * TILE + wrap(x)] ?? "black";

/** Deterministic random numbers (mulberry32): the same seed always gives the same tile. */
export const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Smooth noise in [0,1] that repeats every tile: random values on a 4 px lattice, blended. */
export const tileNoise = (seed: number, step = 4) => {
  const r = rng(seed);
  const n = TILE / step;
  const lattice = Array.from({ length: n * n }, () => r());
  const at = (i: number, j: number) => lattice[(((j % n) + n) % n) * n + (((i % n) + n) % n)] ?? 0;
  return (x: number, y: number) => {
    const fx = x / step;
    const fy = y / step;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const u = fx - i;
    const v = fy - j;
    const top = at(i, j) * (1 - u) + at(i + 1, j) * u;
    const bottom = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u;
    return top * (1 - v) + bottom * v;
  };
};

/** Pick a shade from dark to light by a value in [0,1]. */
export const shade = (shades: readonly Colour[], v: number): Colour =>
  shades[Math.min(shades.length - 1, Math.max(0, Math.floor(v * shades.length)))] ?? "black";

export const each = (f: (x: number, y: number) => void) => {
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) f(x, y);
};

/** Swap x and y: turns a north–south roof into an east–west one. */
export const transpose = (t: Tile): Tile => {
  const out = blank("black");
  each((x, y) => set(out, x, y, get(t, y, x)));
  return out;
};
