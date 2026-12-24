import type { Grid } from "../grid.ts";

const WATER = 3; // index of "water" in GroundTypes
/** Half the walker's footprint in metres: the feet box tested against the cells. */
const FOOT = 1.2;

/** True where the walker may not stand: buildings, water and outside the grid. */
export const blockedAt = (grid: Grid) => (x: number, y: number) => {
  const cx = Math.floor(x / grid.cellSize);
  const cy = Math.floor(y / grid.cellSize);
  if (cx < 0 || cy < 0 || cx >= grid.width || cy >= grid.height) return true;
  const i = cy * grid.width + cx;
  return (grid.buildingCells[i] ?? 0) > 0 || grid.groundCells[i] === WATER;
};

/**
 * Move by (dx, dy) in grid metres (x east, y north). Each axis is tried on its own, so
 * walking diagonally into a wall slides along it instead of stopping dead.
 */
export const mover = (grid: Grid) => {
  const blocked = blockedAt(grid);
  const free = (x: number, y: number) =>
    !blocked(x - FOOT, y - FOOT) &&
    !blocked(x + FOOT, y - FOOT) &&
    !blocked(x - FOOT, y + FOOT) &&
    !blocked(x + FOOT, y + FOOT);

  const move = (p: { x: number; y: number }, dx: number, dy: number) => {
    if (free(p.x + dx, p.y)) p.x += dx;
    if (free(p.x, p.y + dy)) p.y += dy;
  };

  /** The nearest free spot to (x, y), searched in growing rings of cells. */
  const nearestFree = (x: number, y: number) => {
    const s = grid.cellSize;
    for (let r = 0; r < 200; r++)
      for (let i = -r; i <= r; i++)
        for (const [ox, oy] of [
          [i, -r],
          [i, r],
          [-r, i],
          [r, i],
        ] as const) {
          const px = x + ox * s;
          const py = y + oy * s;
          if (free(px, py)) return { x: px, y: py };
        }
    return { x, y };
  };
  return { move, nearestFree };
};
