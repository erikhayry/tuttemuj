import { WorldGrid } from "@tuttemuj/schema";
import { Schema } from "effect";
import gridJson from "../data/grid.json";

/** Expand [value, count] run-length pairs back to one value per cell. */
const expand = (pairs: ReadonlyArray<readonly [number, number]>, size: number) => {
  const out = new Uint16Array(size);
  let i = 0;
  for (const [v, n] of pairs) {
    out.fill(v, i, i + n);
    i += n;
  }
  return out;
};

// Validate the file at the boundary, then hand out flat typed arrays for the renderer.
export const loadGrid = () => {
  const grid = Schema.decodeUnknownSync(WorldGrid)(gridJson);
  const size = grid.width * grid.height;
  return {
    ...grid,
    groundCells: expand(grid.ground, size),
    buildingCells: expand(grid.building, size),
    storeyCells: expand(grid.storeys, size),
  };
};
export type Grid = ReturnType<typeof loadGrid>;
