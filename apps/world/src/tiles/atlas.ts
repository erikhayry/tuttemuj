import type { GroundType } from "@tuttemuj/schema";

/** Tiles are 16×16 pixels, laid out in rows of 8 in one atlas PNG. */
export const TILE = 16;
export const COLS = 8;

/** Atlas order. The script draws them in this order; the shaders look them up by index. */
export const tileNames = [
  "grass",
  "forest",
  "asphalt",
  "gravel",
  "pavement",
  "sand",
  "water0",
  "water1",
  "roofGableNsRed",
  "roofGableNsBlack",
  "roofGableNsGrey",
  "roofGableEwRed",
  "roofGableEwBlack",
  "roofGableEwGrey",
  "roofFlatGrey",
  "roofFlatBlack",
  "wallRed",
  "wallOchre",
  "wallWhite",
  "wallGrey",
  // Edge tiles (#165): row = distance from the border, see scripts/tiles/edges.ts.
  "edgeCurb",
  "edgeVerge",
  "edgeShoreLand",
  "edgeShoreWater0",
  "edgeShoreWater1",
  "edgeSnowbank",
  "edgeIceRim",
  // Winter (#165).
  "snow",
  "snowForest",
  "snowRoad",
  "snowPath",
  "ice",
  "roofSnowGableNs",
  "roofSnowGableEw",
  "roofSnowFlat",
] as const;
export type TileName = (typeof tileNames)[number];

export const ROWS = Math.ceil(tileNames.length / COLS);
export const tileIndex = (name: TileName) => tileNames.indexOf(name);

/** Which tile covers each ground type. Water also uses the next tile as its second frame. */
export const groundTile: Record<GroundType, TileName> = {
  grass: "grass",
  road: "asphalt",
  path: "gravel",
  water: "water0",
  building: "pavement",
  sand: "sand",
  forest: "forest",
};

/** The same ground in winter. Ice does not move, so it has one frame. */
export const winterGroundTile: Record<GroundType, TileName> = {
  grass: "snow",
  road: "snowRoad",
  path: "snowPath",
  water: "ice",
  building: "snowPath",
  sand: "snow",
  forest: "snowForest",
};

/** Served by Vite from `public/`; written by `pnpm --filter @tuttemuj/world build-tiles`. */
export const atlasUrl = "/tiles/atlas.png";
