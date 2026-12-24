import * as THREE from "three";
import type { Pickup } from "./cards.ts";

const OPEN = 0x5ae0ff;
const TAKEN = 0x6a6a78;
/** How close (metres) the walker must come to pick one up. */
export const REACH = 5;

type Spot = { readonly x: number; readonly y: number };

/**
 * One small spinning diamond per pickup, all in one InstancedMesh. Collected ones turn grey
 * and stop spinning, so the town shows where you have already been.
 * Many places sit inside a building, so each diamond stands at `spotOf(place)`: the nearest
 * spot the walker can reach. They draw on top of the buildings (no depth test) so none hide.
 */
export const pickupLayer = (
  pickups: ReadonlyArray<Pickup>,
  collected: ReadonlySet<string>,
  spotOf: (x: number, y: number) => Spot,
) => {
  const spots = pickups.map((p) => spotOf(p.marker.x, p.marker.y));
  const geo = new THREE.OctahedronGeometry(2.2);
  const material = new THREE.MeshBasicMaterial({ depthTest: false });
  const mesh = new THREE.InstancedMesh(geo, material, pickups.length);
  mesh.renderOrder = 1;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const scale = new THREE.Vector3(1, 1.5, 1);
  const colour = new THREE.Color();

  const paint = () => {
    pickups.forEach((p, i) => {
      mesh.setColorAt(i, colour.set(collected.has(p.marker.id) ? TAKEN : OPEN));
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  const tick = (now: number) => {
    const bob = Math.sin(now / 300) * 0.6;
    pickups.forEach((p, i) => {
      const open = !collected.has(p.marker.id);
      q.setFromAxisAngle(up, open ? now / 400 : 0);
      const at = spots[i] ?? p.marker;
      const pos = new THREE.Vector3(at.x, 4 + (open ? bob : 0), -at.y);
      mesh.setMatrixAt(i, m.compose(pos, q, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  /** The pickup within REACH of (x, y), nearest first. */
  const near = (x: number, y: number) => {
    let best: Pickup | undefined;
    let bestD = REACH;
    pickups.forEach((p, i) => {
      const at = spots[i] ?? p.marker;
      const d = Math.hypot(at.x - x, at.y - y);
      if (d < bestD) [best, bestD] = [p, d];
    });
    return best;
  };

  /** The nearest pickup not yet collected, and the spot it stands at (for the compass). */
  const nearestOpen = (x: number, y: number) => {
    let best: { pickup: Pickup; at: Spot } | undefined;
    let bestD = Number.POSITIVE_INFINITY;
    pickups.forEach((p, i) => {
      if (collected.has(p.marker.id)) return;
      const at = spots[i] ?? p.marker;
      const d = Math.hypot(at.x - x, at.y - y);
      if (d < bestD) [best, bestD] = [{ pickup: p, at }, d];
    });
    return best;
  };

  paint();
  tick(0);
  mesh.computeBoundingSphere();
  return { mesh, tick, paint, near, nearestOpen };
};
