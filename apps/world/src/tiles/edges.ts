import { type TileName, tileIndex } from "./atlas.ts";

/**
 * Which edge tile a cell draws along a neighbour of another kind (#165). The edge is
 * drawn on the `on` cell, over its own tile, near the border with any `next` cell.
 * Summer and winter rules both live here; winter cells use winter tiles, so each rule
 * only ever matches in its own season.
 */
type Rule = { on: TileName[]; next: TileName[]; edge: TileName };

const greens: TileName[] = ["grass", "forest", "sand"];
const snowy: TileName[] = ["snow", "snowForest", "snowPath"];

const rules: Rule[] = [
  { on: ["asphalt"], next: [...greens, "gravel"], edge: "edgeCurb" },
  { on: ["gravel"], next: ["grass", "forest"], edge: "edgeVerge" },
  { on: [...greens, "gravel"], next: ["water0"], edge: "edgeShoreLand" },
  { on: ["water0"], next: [...greens, "gravel", "asphalt", "pavement"], edge: "edgeShoreWater0" },
  { on: ["snowRoad"], next: snowy, edge: "edgeSnowbank" },
  { on: ["ice"], next: [...snowy, "snowRoad"], edge: "edgeIceRim" },
];

/** Tiles with a second animation frame right after them in the atlas. */
const animated: TileName[] = ["water0", "edgeShoreWater0"];

const anyOf = (v: string, names: TileName[]) =>
  names.map((n) => `${v} == ${tileIndex(n)}.0`).join(" || ");

/**
 * GLSL written from the tables above (the shader cannot read JS objects, so we generate
 * the if-chain once at start-up). Needs `uniform float uFrame` declared before it.
 */
export const edgeGlsl = /* glsl */ `
float edgeFor(float self, float other) {
  ${rules
    .map(
      (r) =>
        `if ((${anyOf("self", r.on)}) && (${anyOf("other", r.next)})) return ${tileIndex(r.edge)}.0;`,
    )
    .join("\n  ")}
  return -1.0;
}
float framed(float tile) {
  return (${anyOf("tile", animated)}) ? tile + uFrame : tile;
}
`;
