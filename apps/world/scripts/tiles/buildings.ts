import type { Colour } from "../../src/tiles/palette.ts";
import { blank, each, rng, set, type Tile, transpose } from "./draw.ts";

/** Roof and wall tiles. Roofs are lit from the north-west, like the viewer's sun. */

type RoofShades = { lit: Colour; litLine: Colour; dark: Colour; darkLine: Colour; ridge: Colour };

export const roofShades = {
  red: { lit: "red2", litLine: "red1", dark: "red1", darkLine: "red0", ridge: "red0" },
  black: {
    lit: "asphalt1",
    litLine: "asphalt0",
    dark: "black",
    darkLine: "asphalt0",
    ridge: "grey0",
  },
  grey: { lit: "grey1", litLine: "grey0", dark: "grey0", darkLine: "asphalt1", ridge: "white" },
} as const satisfies Record<string, RoofShades>;

/**
 * A gable roof with its ridge running north–south down the middle of the tile:
 * the west slope is lit, the east slope in shade, courses run down each slope.
 * The viewer stretches it across the building's width.
 */
export const gableNs = (s: RoofShades): Tile => {
  const t = blank(s.lit);
  each((x, y) => {
    const west = x < 8;
    const line = (y + (west ? 0 : 2)) % 4 === 0;
    set(t, x, y, west ? (line ? s.litLine : s.lit) : line ? s.darkLine : s.dark);
    if (x === 0 || x === 15) set(t, x, y, s.darkLine); // eaves
    if (x === 7 || x === 8) set(t, x, y, s.ridge);
  });
  return t;
};
export const gableEw = (s: RoofShades): Tile => transpose(gableNs(s));

/** A flat felt or tin roof, tiled across the building with gravel specks and a vent. */
export const flat = (base: Colour, fleck: Colour, seed: number): Tile => {
  const t = blank(base);
  const r = rng(seed);
  each((x, y) => {
    if (r() < 0.12) set(t, x, y, fleck);
  });
  for (const [x, y] of [
    [10, 4],
    [11, 4],
    [10, 5],
    [11, 5],
  ] as const)
    set(t, x, y, "asphalt0");
  return t;
};

type WallShades = { board: Colour; boardLight: Colour; seam: Colour; frame: Colour };

export const wallShades = {
  red: { board: "red1", boardLight: "red2", seam: "red0", frame: "white" },
  ochre: { board: "ochre1", boardLight: "ochre2", seam: "ochre0", frame: "white" },
  white: { board: "white", boardLight: "white", seam: "stone1", frame: "grey0" },
  grey: { board: "stone1", boardLight: "stone1", seam: "stone0", frame: "grey0" },
} as const satisfies Record<string, WallShades>;

/**
 * One storey of wall, 8 m wide: horizontal boards (or plaster), two windows with a
 * cross bar, and a trim line at the floor.
 */
export const wall = (s: WallShades): Tile => {
  const t = blank(s.board);
  each((x, y) => {
    set(t, x, y, y % 3 === 2 ? s.seam : y % 3 === 0 ? s.boardLight : s.board);
    if (y === 15) set(t, x, y, s.frame);
  });
  for (const left of [2, 9]) {
    for (let y = 4; y <= 11; y++)
      for (let x = left; x <= left + 4; x++) {
        const edge = y === 4 || y === 11 || x === left || x === left + 4;
        const bar = y === 7 || x === left + 2;
        set(t, x, y, edge || bar ? s.frame : "glass");
      }
    for (let x = left; x <= left + 4; x++) set(t, x, 12, s.seam); // sill shadow
  }
  return t;
};
