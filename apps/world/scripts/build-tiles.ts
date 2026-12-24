import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { COLS, ROWS, TILE, type TileName, tileNames } from "../src/tiles/atlas.ts";
import { palette } from "../src/tiles/palette.ts";
import { flat, gableEw, gableNs, roofShades, wall, wallShades } from "./tiles/buildings.ts";
import type { Tile } from "./tiles/draw.ts";
import { curb, iceRim, shoreLand, shoreWater, snowbank, verge } from "./tiles/edges.ts";
import { asphalt, forest, grass, gravel, pavement, sand, water } from "./tiles/ground.ts";
import { encodePng } from "./tiles/png.ts";
import {
  ice,
  snow,
  snowFlat,
  snowForest,
  snowGableEw,
  snowGableNs,
  snowPath,
  snowRoad,
} from "./tiles/winter.ts";

/**
 * Draws every tile from code (no source images) and writes one atlas PNG.
 * Usage: tsx scripts/build-tiles.ts [preview.png scale]  — the optional preview is the
 * atlas scaled up for looking at; it is not committed.
 */
const tiles: Record<TileName, () => Tile> = {
  grass,
  forest,
  asphalt,
  gravel,
  pavement,
  sand,
  water0: () => water(0),
  water1: () => water(1),
  roofGableNsRed: () => gableNs(roofShades.red),
  roofGableNsBlack: () => gableNs(roofShades.black),
  roofGableNsGrey: () => gableNs(roofShades.grey),
  roofGableEwRed: () => gableEw(roofShades.red),
  roofGableEwBlack: () => gableEw(roofShades.black),
  roofGableEwGrey: () => gableEw(roofShades.grey),
  roofFlatGrey: () => flat("grey0", "grey1", 81),
  roofFlatBlack: () => flat("black", "asphalt1", 82),
  wallRed: () => wall(wallShades.red),
  wallOchre: () => wall(wallShades.ochre),
  wallWhite: () => wall(wallShades.white),
  wallGrey: () => wall(wallShades.grey),
  edgeCurb: curb,
  edgeVerge: verge,
  edgeShoreLand: shoreLand,
  edgeShoreWater0: () => shoreWater(0),
  edgeShoreWater1: () => shoreWater(1),
  edgeSnowbank: snowbank,
  edgeIceRim: iceRim,
  snow,
  snowForest,
  snowRoad,
  snowPath,
  ice,
  roofSnowGableNs: snowGableNs,
  roofSnowGableEw: snowGableEw,
  roofSnowFlat: snowFlat,
};

const render = (scale: number) => {
  const w = COLS * TILE * scale;
  const h = ROWS * TILE * scale;
  const rgba = new Uint8Array(w * h * 4); // unused cells stay transparent
  tileNames.forEach((name, i) => {
    const tile = tiles[name]();
    const ox = (i % COLS) * TILE;
    const oy = Math.floor(i / COLS) * TILE;
    tile.forEach((colour, p) => {
      if (colour === "clear") return; // stays transparent
      const hex = palette[colour];
      for (let sy = 0; sy < scale; sy++)
        for (let sx = 0; sx < scale; sx++) {
          const x = (ox + (p % TILE)) * scale + sx;
          const y = (oy + Math.floor(p / TILE)) * scale + sy;
          rgba.set([(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, 255], (y * w + x) * 4);
        }
    });
  });
  return encodePng(w, h, rgba);
};

const write = (path: string, png: Buffer) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, png);
  console.log(`wrote ${path} (${png.length} bytes)`);
};

const used = new Set(tileNames.flatMap((n) => tiles[n]()).filter((c) => c !== "clear"));
console.log(
  `${tileNames.length} tiles, ${used.size}/${Object.keys(palette).length} palette colours used`,
);
write(resolve(import.meta.dirname, "../public/tiles/atlas.png"), render(1));
const [preview, scale] = process.argv.slice(2);
if (preview) write(resolve(preview), render(Number(scale ?? 8)));
