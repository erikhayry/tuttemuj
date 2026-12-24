import * as THREE from "three";
import type { Grid } from "./grid.ts";
import { churchRoof, heightScale, metresPerStorey, roofColours } from "./palette.ts";

/**
 * Every building cell is one box, all drawn in a single InstancedMesh (one draw call).
 * Walls get darker than roofs from the directional light, which shows the height.
 */
export const buildingMesh = (grid: Grid) => {
  const { width, height, cellSize, buildingCells, storeyCells } = grid;
  let count = 0;
  for (const b of buildingCells) if (b > 0) count++;

  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), count);
  const m = new THREE.Matrix4();
  const colour = new THREE.Color();
  /** Building number of each instance, so `hide` can find a building's boxes. */
  const owner = new Uint16Array(count);
  let n = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const b = buildingCells[i] ?? 0;
      if (b === 0) continue;
      const storeys = storeyCells[i] ?? 1;
      const h = storeys * metresPerStorey * heightScale;
      m.makeScale(cellSize, h, cellSize).setPosition(
        (x + 0.5) * cellSize,
        0,
        -(y + 0.5) * cellSize,
      );
      mesh.setMatrixAt(n, m);
      owner[n] = b;
      mesh.setColorAt(
        n,
        colour.set(storeys >= 6 ? churchRoof : (roofColours[b % roofColours.length] ?? 0)),
      );
      n++;
    }

  /** Each box's own matrix, so a hidden box can come back (historic mode, #171). */
  const shown = new Float32Array(mesh.instanceMatrix.array);
  /**
   * Squash the boxes of these buildings to nothing (a voxel model stands there, or the building
   * isn't built yet in the chosen year) and give every other box its own matrix back.
   */
  const hide = (buildings: ReadonlySet<number>) => {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < count; i++)
      if (buildings.has(owner[i] ?? 0)) mesh.setMatrixAt(i, zero);
      else mesh.setMatrixAt(i, m.fromArray(shown, i * 16));
    mesh.instanceMatrix.needsUpdate = true; // re-upload the matrices to the GPU
    mesh.computeBoundingSphere();
  };
  return { mesh, hide };
};

export const lights = () => {
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-250, 800, -400); // from the north-west, so the south walls we see are in shade
  return [new THREE.AmbientLight(0xffffff, 0.9), sun];
};
