import type * as THREE from "three";
import type { Grid } from "../grid.ts";
import { tileBuildings } from "./building-material.ts";
import { animateWater, groundTileMaterial } from "./ground-material.ts";
import { loadAtlas } from "./texture.ts";

/**
 * The one entry point the scene uses: swaps the flat colours of the ground and building
 * meshes for the pixel tile set (#122) and returns a tick for the water animation.
 */
export const applyTiles = (grid: Grid, ground: THREE.Mesh, buildings: THREE.InstancedMesh) => {
  const atlas = loadAtlas();
  const groundMaterial = groundTileMaterial(grid, atlas);
  ground.material = groundMaterial;
  tileBuildings(buildings, grid, atlas);
  return (now: number) => animateWater(groundMaterial, now);
};
