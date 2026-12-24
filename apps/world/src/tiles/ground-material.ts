import { GroundTypes } from "@tuttemuj/schema";
import * as THREE from "three";
import type { Grid } from "../grid.ts";
import { groundTile, tileIndex } from "./atlas.ts";
import { tileLookup } from "./texture.ts";

/** One ground tile spans 16 m (4 × 4 cells), so a tile pixel is about a metre. */
const TILE_METRES = 16;
const WATER = tileIndex("water0");

/**
 * The ground shader. A small data texture holds one tile index per 4 m cell; the
 * fragment shader looks the index up, then picks the pixel from the atlas by world
 * position, so tiles run on seamlessly across cells.
 */
export const groundTileMaterial = (grid: Grid, atlas: THREE.Texture) => {
  const data = new Uint8Array(grid.width * grid.height);
  const byType = GroundTypes.map((t) => tileIndex(groundTile[t]));
  grid.groundCells.forEach((v, i) => {
    data[i] = byType[v] ?? 0;
  });
  const cells = new THREE.DataTexture(data, grid.width, grid.height, THREE.RedFormat);
  cells.magFilter = THREE.NearestFilter;
  cells.minFilter = THREE.NearestFilter;
  cells.needsUpdate = true;

  // ShaderMaterial is three's "bring your own shader": we write the GLSL, three adds
  // the camera matrices and compiles it.
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uCells: { value: cells },
      uSize: { value: new THREE.Vector2(grid.width, grid.height).multiplyScalar(grid.cellSize) },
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
      uniform vec2 uSize;
      uniform float uFrame;
      varying vec2 vUv;
      void main() {
        float tile = floor(texture2D(uCells, vUv).r * 255.0 + 0.5);
        if (tile == ${WATER}.0) tile += uFrame;
        vec2 local = fract(vUv * uSize / ${TILE_METRES}.0);
        // The atlas is tagged sRGB, so the GPU hands us linear colour; colorspace_fragment
        // converts back for the screen.
        gl_FragColor = vec4(tileTexel(tile, local).rgb, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
};

/** Flip the water between its two frames about twice a second. */
export const animateWater = (material: THREE.ShaderMaterial, now: number) => {
  const frame = material.uniforms.uFrame;
  if (frame) frame.value = Math.floor(now / 500) % 2;
};
