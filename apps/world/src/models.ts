import type { WorldModel } from "@tuttemuj/schema";
import * as THREE from "three";
import { buildMesh, VOXLoader } from "three/examples/jsm/loaders/VOXLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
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
 * All models merged into one mesh: one draw call however many buildings get a model.
 * Resolves with the mesh and the building numbers whose boxes it replaces. A model that fails
 * to load is skipped, so its plain box stays.
 */
export const loadModels = async (models: ReadonlyArray<WorldModel>) => {
  const loaded = await Promise.allSettled(models.map(loadModel));
  const geometries: THREE.BufferGeometry[] = [];
  const replaced = new Set<number>();
  loaded.forEach((r, i) => {
    if (r.status === "rejected") {
      console.warn(r.reason);
      return;
    }
    geometries.push(r.value);
    for (const b of models[i]?.buildings ?? []) replaced.add(b);
  });
  const merged = mergeGeometries(geometries);
  if (!merged) return undefined;
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true }));
  return { mesh, replaced, triangles: (merged.index?.count ?? 0) / 3 };
};
