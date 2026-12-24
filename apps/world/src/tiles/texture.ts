import * as THREE from "three";
import { atlasUrl, COLS, ROWS, TILE } from "./atlas.ts";

/**
 * Loads the tile atlas with nearest-neighbour filtering and no mipmaps, so every pixel
 * stays a hard square. flipY is off: v = 0 is the atlas's top row, like the PNG.
 */
export const loadAtlas = () => {
  const texture = new THREE.TextureLoader().load(atlasUrl);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/**
 * GLSL shared by the tile shaders: the atlas UV of pixel `local` (0–1, y up) in tile
 * `tile`. It snaps to the texel centre, so neighbouring tiles never bleed in.
 */
export const tileLookup = /* glsl */ `
uniform sampler2D uAtlas;
vec4 tileTexel(float tile, vec2 local) {
  vec2 px = clamp(floor(local * ${TILE}.0), 0.0, ${TILE - 1}.0);
  float col = mod(tile, ${COLS}.0);
  float row = floor(tile / ${COLS}.0);
  vec2 texel = vec2(col * ${TILE}.0 + px.x, row * ${TILE}.0 + (${TILE - 1}.0 - px.y)) + 0.5;
  return texture2D(uAtlas, texel / vec2(${COLS * TILE}.0, ${ROWS * TILE}.0));
}
`;
