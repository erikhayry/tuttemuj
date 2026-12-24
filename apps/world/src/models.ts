import type { WorldModel } from "@tuttemuj/schema";
import * as THREE from "three";
import { buildMesh, VOXLoader } from "three/examples/jsm/loaders/VOXLoader.js";
import { heightScale } from "./palette.ts";

/**
 * VOXLoader's mesh is centred on the model box, in voxels, with VOX z turned into three's y.
 * This matrix moves it onto the map: origin voxel to (0, 0), voxels to metres (taller by
 * heightScale, like the boxes), turned back by +angle, then moved to the model's grid metres.
 */
const placement = (m: WorldModel, size: { x: number; y: number; z: number }) => {
  const [ox, oy] = m.originCell;
  const vs = m.voxelSize;
  return new THREE.Matrix4()
    .makeTranslation(m.x, 0, -m.y) // world: x east, z = -north
    .multiply(new THREE.Matrix4().makeRotationY(m.angle)) // +angle about y = counter-clockwise from above
    .multiply(new THREE.Matrix4().makeScale(vs, vs * heightScale, vs))
    .multiply(new THREE.Matrix4().makeTranslation(size.x / 2 - ox, size.z / 2, oy - size.y / 2));
};

/** Load one .vox and return its greedy-meshed geometry, already placed in world metres. */
const loadModel = async (m: WorldModel) => {
  const result = await new VOXLoader().loadAsync(`/models/${m.file}`);
  const chunk = result.chunks[0];
  if (!chunk) throw new Error(`${m.file}: no voxels`);
  const mesh = buildMesh(chunk); // greedy meshing: same-colour faces merged into big quads
  const geometry = mesh.geometry.applyMatrix4(placement(m, chunk.size));
  (mesh.material as THREE.Material).dispose();
  return geometry;
};

/**
 * One mesh per model, so historic mode (#171) can show or hide each one: about 20 draw calls,
 * still cheap. Resolves with a mesh per model that loaded; a model that fails to load is
 * skipped, so its plain box stays.
 */
export const loadModels = async (models: ReadonlyArray<WorldModel>) => {
  const loaded = await Promise.allSettled(models.map(loadModel));
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const meshes: Array<{ model: WorldModel; mesh: THREE.Mesh }> = [];
  let triangles = 0;
  loaded.forEach((r, i) => {
    const model = models[i];
    if (r.status === "rejected" || !model) {
      if (r.status === "rejected") console.warn(r.reason);
      return;
    }
    meshes.push({ model, mesh: new THREE.Mesh(r.value, material) });
    triangles += (r.value.index?.count ?? 0) / 3;
  });
  return { meshes, triangles };
};
