// A round water tower: a shaft with a door, a flared underside, a wide tank with a window band near
// its top (a café or lookout), and a low cone for a cap. Every layer is a disc around (cx, cy).
import type { Palette, WaterTower } from "@tuttemuj/schema";
import type { Grid } from "./grid.ts";

export interface TowerCentre {
  /** Centre in grid cells (may fall between cells). */
  readonly cx: number;
  readonly cy: number;
  /** Metres per voxel. */
  readonly vs: number;
}

/** Fill one layer: every cell whose centre is within `r` cells of the centre. */
const disc = (
  g: Grid,
  c: TowerCentre,
  z: number,
  r: number,
  color: (x: number, y: number) => string,
) => {
  for (let y = Math.floor(c.cy - r); y <= Math.ceil(c.cy + r); y++)
    for (let x = Math.floor(c.cx - r); x <= Math.ceil(c.cx + r); x++)
      if (Math.hypot(x + 0.5 - c.cx, y + 0.5 - c.cy) <= r) g.set(x, y, z, color(x, y));
};

export const paintWaterTower = (g: Grid, c: TowerCentre, t: WaterTower, p: Palette): void => {
  const v = (m: number) => Math.round(m / c.vs);
  const shaftR = t.shaft / c.vs / 2;
  const tankR = t.tank / c.vs / 2;
  const top = v(t.height);
  const tankTop = top - v(t.cap);
  const tankBottom = tankTop - v(t.tankHeight);
  // The underside flares out at 45° from the shaft to the tank.
  const flare = Math.max(0, Math.round(tankR - shaftR));
  const flareBottom = tankBottom - flare;
  const windowsFrom = tankTop - v(t.windows ?? 0) - 1;
  const doorHalf = Math.max(1, v(0.75));
  const doorTall = v(2.2);
  const wall = () => p.wall;

  for (let z = 0; z < flareBottom; z++)
    // A door on the side facing low y, in the middle.
    disc(g, c, z, shaftR, (x, y) =>
      z < doorTall && y < c.cy - shaftR + 1 && Math.abs(x + 0.5 - c.cx) <= doorHalf
        ? p.door
        : p.wall,
    );
  for (let z = flareBottom; z < tankBottom; z++) disc(g, c, z, shaftR + (z - flareBottom), wall);
  for (let z = tankBottom; z < tankTop; z++) {
    // Trim rings at the tank's bottom and top; the window band runs round just under the top ring.
    const color =
      z === tankBottom || z === tankTop - 1 ? p.trim : z >= windowsFrom ? p.window : p.wall;
    disc(g, c, z, tankR, () => color);
  }
  // The cap: a cone from a little past the tank's rim up to one voxel.
  const capR = tankR + 1;
  const capTall = Math.max(1, top - tankTop);
  for (let z = tankTop; z < top; z++)
    disc(g, c, z, Math.max(0.5, capR * (1 - (z - tankTop) / capTall)), () => p.spire ?? p.roof);
};
