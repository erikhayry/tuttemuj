import type { WorldBbox } from "@tuttemuj/schema";

/** Town centre, from docs/3d-world.md: covers all located centre places. */
export const centreBbox: WorldBbox = { south: 63.512, west: 22.512, north: 63.533, east: 22.552 };

/** Grid cell size in metres. */
export const cellSize = 4;
