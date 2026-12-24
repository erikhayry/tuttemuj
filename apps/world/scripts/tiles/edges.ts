import type { Colour } from "../../src/tiles/palette.ts";
import { blank, each, rng, set, type Tile } from "./draw.ts";

/**
 * Edge (transition) tiles. Row y is the distance in pixels (metres) from the border, so
 * row 0 touches the neighbouring cell; x runs along the border and wraps every 16 m.
 * Everything below the drawn band is "clear", so the cell's own tile shows through.
 * The ground shader turns the tile to face whichever side the neighbour is on.
 */

/** Fill row `y` with `c` where a seeded coin lands under `amount`. */
const band = (t: Tile, y: number, colours: readonly Colour[], amount: number, seed: number) => {
  const r = rng(seed);
  for (let x = 0; x < 16; x++)
    if (r() < amount) set(t, x, y, colours[Math.floor(r() * colours.length)] ?? "black");
};

/** On a road next to grass: a pale kerb stone, then its shadow on the asphalt. */
export const curb = (): Tile => {
  const t = blank("clear");
  each((x) => {
    set(t, x, 0, x % 4 === 3 ? "stone0" : "stone1");
    set(t, x, 1, "asphalt0");
  });
  return t;
};

/** On a gravel path next to grass: tufts that creep in over the edge. */
export const verge = (): Tile => {
  const t = blank("clear");
  band(t, 0, ["grass2", "grass3", "grass2"], 0.85, 101);
  band(t, 1, ["grass2", "earth0"], 0.35, 102);
  return t;
};

/** On land next to water: a strip of wet then dry sand, with a few grass tufts. */
export const shoreLand = (): Tile => {
  const t = blank("clear");
  each((x) => set(t, x, 0, "earth1"));
  band(t, 1, ["earth2", "earth3", "earth2"], 1, 111);
  band(t, 2, ["earth2", "grass3"], 0.45, 112);
  return t;
};

/** On water next to land: a foam line and specks that shift between the two frames. */
export const shoreWater = (frame: 0 | 1): Tile => {
  const t = blank("clear");
  const r = rng(121);
  each((x) => set(t, x, 0, (x + frame * 2) % 5 === 0 ? "white" : "water3"));
  for (let x = 0; x < 16; x++) if (r() < 0.5) set(t, x + frame * 3, 1, "water2");
  return t;
};

/**
 * Winter: on a cleared road next to snow, a one-pixel ploughed bank with lumps of snow
 * pushed onto the road. Kept thin: many roads are only one 4 m cell wide.
 */
export const snowbank = (): Tile => {
  const t = blank("clear");
  each((x) => set(t, x, 0, x % 4 === 1 ? "snow0" : "white"));
  band(t, 1, ["snow0"], 0.25, 141);
  return t;
};

/** Winter: on ice next to land, a rim of snow drifted onto the ice. */
export const iceRim = (): Tile => {
  const t = blank("clear");
  each((x) => set(t, x, 0, "white"));
  band(t, 1, ["white", "snow0"], 0.5, 131);
  return t;
};
