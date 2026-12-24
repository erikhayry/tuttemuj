import { type GroundType, GroundTypes } from "@tuttemuj/schema";
import * as THREE from "three";
import type { Grid } from "../grid.ts";
import { groundTile, type TileName, tileIndex, winterGroundTile } from "./atlas.ts";
import { edgeGlsl } from "./edges.ts";
import { tileLookup } from "./texture.ts";

/** One ground tile spans 16 m (4 × 4 cells), so a tile pixel is about a metre. */
const TILE_METRES = 16;

/** One tile index per 4 m cell, in a one-channel texture the shader can read. */
const cellTexture = (grid: Grid, tiles: Record<GroundType, TileName>) => {
  const data = new Uint8Array(grid.width * grid.height);
  const byType = GroundTypes.map((t) => tileIndex(tiles[t]));
  grid.groundCells.forEach((v, i) => {
    data[i] = byType[v] ?? 0;
  });
  const cells = new THREE.DataTexture(data, grid.width, grid.height, THREE.RedFormat);
  cells.magFilter = THREE.NearestFilter;
  cells.minFilter = THREE.NearestFilter;
  cells.needsUpdate = true;
  return cells;
};

/**
 * Historic mode (#171) hides buildings not built yet; this repaints their footprint cells
 * (grey "building" ground) as grass in both cell maps, and puts them back when shown again.
 */
export const groundClearer = (grid: Grid, material: THREE.ShaderMaterial) => {
  const building = GroundTypes.indexOf("building");
  const maps = [
    { tex: material.uniforms.uCells?.value, tiles: groundTile },
    { tex: material.uniforms.uCellsWinter?.value, tiles: winterGroundTile },
  ].flatMap(({ tex, tiles }) =>
    tex instanceof THREE.DataTexture && tex.image.data instanceof Uint8Array
      ? [{ tex, data: tex.image.data, base: tex.image.data.slice(), grass: tileIndex(tiles.grass) }]
      : [],
  );
  return (hidden: ReadonlySet<number>) => {
    for (const { tex, data, base, grass } of maps) {
      grid.buildingCells.forEach((b, i) => {
        const clear = b !== 0 && hidden.has(b) && grid.groundCells[i] === building;
        data[i] = clear ? grass : (base[i] ?? 0);
      });
      tex.needsUpdate = true; // re-upload the cell map to the GPU
    }
  };
};

/**
 * The ground shader. It looks up the cell's tile index, then picks the pixel from the
 * atlas by world position, so tiles run on seamlessly across cells. Near a border with
 * another kind of cell it lays an edge tile (kerb, verge, shore) over that, turned to
 * face the neighbour. `uWinter` switches between the summer and winter cell maps.
 */
export const groundTileMaterial = (grid: Grid, atlas: THREE.Texture) =>
  // ShaderMaterial is three's "bring your own shader": we write the GLSL, three adds
  // the camera matrices and compiles it.
  new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uCells: { value: cellTexture(grid, groundTile) },
      uCellsWinter: { value: cellTexture(grid, winterGroundTile) },
      uWinter: { value: 0 },
      uCount: { value: new THREE.Vector2(grid.width, grid.height) },
      uFrame: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${tileLookup}
      uniform sampler2D uCells;
      uniform sampler2D uCellsWinter;
      uniform float uWinter;
      uniform vec2 uCount;
      uniform float uFrame;
      varying vec2 vUv;
      ${edgeGlsl}
      float cellAt(vec2 cell) {
        vec2 uv = (cell + 0.5) / uCount;
        float v = uWinter > 0.5 ? texture2D(uCellsWinter, uv).r : texture2D(uCells, uv).r;
        return floor(v * 255.0 + 0.5);
      }
      void main() {
        const float PX = ${grid.cellSize.toFixed(1)}; // tile pixels per cell (1 px = 1 m)
        vec2 world = vUv * uCount * PX;          // metres east and north
        vec2 cell = floor(world / PX);
        vec2 px = floor(world - cell * PX);      // pixel inside the cell, 0..PX-1
        float self = cellAt(cell);
        vec4 c = tileTexel(framed(self), fract(world / ${TILE_METRES}.0));

        // Nearest border with a neighbour that has an edge rule. Sides first, so a
        // corner only wins where no side is closer.
        float edge = -1.0, best = PX, along = 0.0;
        for (int i = 0; i < 8; i++) {
          vec2 o = i == 0 ? vec2(-1, 0) : i == 1 ? vec2(1, 0) : i == 2 ? vec2(0, -1)
            : i == 3 ? vec2(0, 1) : i == 4 ? vec2(-1, -1) : i == 5 ? vec2(1, -1)
            : i == 6 ? vec2(-1, 1) : vec2(1, 1);
          float e = edgeFor(self, cellAt(cell + o));
          if (e < 0.0) continue;
          float dx = o.x < 0.0 ? px.x : PX - 1.0 - px.x;
          float dy = o.y < 0.0 ? px.y : PX - 1.0 - px.y;
          float d = o.y == 0.0 ? dx : o.x == 0.0 ? dy : max(dx, dy);
          if (d < best) { best = d; edge = e; along = o.x == 0.0 ? world.x : world.y; }
        }
        if (edge >= 0.0) {
          // Edge tiles: x runs along the border, row = distance from it.
          vec2 local = vec2((mod(floor(along), 16.0) + 0.5) / 16.0, (15.5 - best) / 16.0);
          vec4 e = tileTexel(framed(edge), local);
          if (e.a > 0.5) c = e;
        }
        // The atlas is tagged sRGB, so the GPU hands us linear colour; colorspace_fragment
        // converts back for the screen.
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

/** Flip the water between its two frames about twice a second. */
export const animateWater = (material: THREE.ShaderMaterial, now: number) => {
  const frame = material.uniforms.uFrame;
  if (frame) frame.value = Math.floor(now / 500) % 2;
};
