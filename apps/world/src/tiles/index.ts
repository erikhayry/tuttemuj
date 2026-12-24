import * as THREE from "three";
import type { Grid } from "../grid.ts";
import { tileBuildings } from "./building-material.ts";
import { animateWater, groundClearer, groundTileMaterial } from "./ground-material.ts";
import { loadAtlas } from "./texture.ts";
import { winterToggle } from "./winter.ts";

/**
 * The one entry point the scene uses: swaps the flat colours of the ground and building
 * meshes for the pixel tile set (#122, #165), hooks up the winter key, and returns a
 * tick for the water animation and `clearGround` for historic mode's empty footprints.
 */
export const applyTiles = (grid: Grid, ground: THREE.Mesh, buildings: THREE.InstancedMesh) => {
  const atlas = loadAtlas();
  const groundMaterial = groundTileMaterial(grid, atlas);
  ground.material = groundMaterial;
  tileBuildings(buildings, grid, atlas);
  const shaders = [groundMaterial, buildings.material].filter(
    (m): m is THREE.ShaderMaterial => m instanceof THREE.ShaderMaterial,
  );
  winterToggle(shaders);
  return {
    tick: (now: number) => animateWater(groundMaterial, now),
    clearGround: groundClearer(grid, groundMaterial),
  };
};
