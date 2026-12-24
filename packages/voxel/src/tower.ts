// A square tower with louvred openings near the top and a spire that narrows to one voxel.
import type { Palette } from "@tuttemuj/schema";
import type { Grid } from "./grid.ts";

export interface TowerBox {
  /** Centre in grid cells. */
  readonly cx: number;
  readonly cy: number;
  /** Half the side, in cells. */
  readonly half: number;
  /** Top of the tower walls, in voxels. */
  readonly top: number;
  /** Spire height, in voxels. */
  readonly spire: number;
  readonly vs: number;
}

export const paintTower = (g: Grid, t: TowerBox, palette: Palette): void => {
  const x0 = Math.round(t.cx - t.half);
  const y0 = Math.round(t.cy - t.half);
  const side = Math.round(t.half * 2);
  const louvre = Math.round(2.5 / t.vs);
  for (let dx = 0; dx < side; dx++)
    for (let dy = 0; dy < side; dy++) {
      const rimX = dx === 0 || dx === side - 1;
      const rimY = dy === 0 || dy === side - 1;
      const middle = (rimX ? dy : dx) % 3 === 1;
      for (let z = 0; z < t.top; z++) {
        let color = palette.wall;
        if (rimX && rimY) color = palette.trim;
        else if ((rimX || rimY) && middle && z >= t.top - louvre - 1 && z < t.top - 1)
          color = palette.window;
        else if (z === t.top - 1) color = palette.trim;
        g.set(x0 + dx, y0 + dy, z, color);
      }
    }
  // The spire: each layer a square a little smaller than the one below.
  const spire = palette.spire ?? palette.roof;
  for (let z = 0; z < t.spire; z++) {
    const half = Math.max(0, (side / 2) * (1 - z / t.spire));
    const lo = Math.round(t.cx - half);
    const hi = Math.max(lo + 1, Math.round(t.cx + half));
    const loY = Math.round(t.cy - half);
    const hiY = Math.max(loY + 1, Math.round(t.cy + half));
    for (let x = lo; x < hi; x++) for (let y = loY; y < hiY; y++) g.set(x, y, t.top + z, spire);
  }
  // A one-voxel finial (the weathercock's pole) on the very top.
  const tip = Math.round(1 / t.vs);
  for (let z = 0; z < tip; z++)
    g.set(Math.round(t.cx - 0.5), Math.round(t.cy - 0.5), t.top + t.spire + z, palette.trim);
};
