import type { GroundType } from "@tuttemuj/schema";

/** Our own flat palette (original, not taken from any game). */
export const groundColour: Record<GroundType, number> = {
  grass: 0x4f7a3a,
  road: 0x55555e,
  path: 0xb59a6a,
  water: 0x2f5f9a,
  building: 0x3a3a40,
  sand: 0xd8c27a,
  forest: 0x2f5a2c,
};

export const roofColours = [0x9c3b2e, 0x7a2f2a, 0x5e6670, 0x8a6a4a, 0xb4553a, 0x6d7f8c];
export const churchRoof = 0xd9d4c4;
export const markerColour = 0xffd45a;

export const metresPerStorey = 3;
/** Blocks are drawn taller than real so the walls read from above, like old top-down games. */
export const heightScale = 2.5;
