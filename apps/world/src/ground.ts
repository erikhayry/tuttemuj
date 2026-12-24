import { GroundTypes } from "@tuttemuj/schema";
import * as THREE from "three";
import type { Grid } from "./grid.ts";
import { groundColour } from "./palette.ts";

/**
 * The whole ground is one plane with a texture of one texel per 4 m cell.
 * NearestFilter keeps every cell a hard-edged square.
 */
export const groundMesh = (grid: Grid) => {
  const data = new Uint8Array(grid.width * grid.height * 4);
  // Raw sRGB bytes straight from the hex palette (the texture is tagged sRGB below).
  const rgb = GroundTypes.map((t) => {
    const hex = groundColour[t];
    return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, 255];
  });
  grid.groundCells.forEach((v, i) => {
    data.set(rgb[v] ?? rgb[0] ?? [0, 0, 0, 255], i * 4);
  });
  const texture = new THREE.DataTexture(data, grid.width, grid.height);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const w = grid.width * grid.cellSize;
  const h = grid.height * grid.cellSize;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  // The plane is built in XY; lay it flat so north (+y in the grid) points to -z.
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(w / 2, 0, -h / 2);
  return mesh;
};
