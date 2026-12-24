import type { PhotoSpot } from "@tuttemuj/schema";
import * as THREE from "three";
import { centreBbox } from "../../scripts/bbox.ts";
import { projector } from "../../scripts/project.ts";
import { REACH } from "./pickups.ts";

type Spot = { readonly x: number; readonly y: number };
const COMPASS_POINTS = [
  "norr",
  "nordost",
  "öster",
  "sydost",
  "söder",
  "sydväst",
  "väster",
  "nordväst",
];
/** "mot öster" for a bearing in degrees (0 = north, clockwise). */
export const towards = (bearing: number) =>
  `mot ${COMPASS_POINTS[Math.round(bearing / 45) % 8] ?? "norr"}`;

/**
 * "Stå där fotografen stod": a yellow ring on the ground at a photo's camera point. The compass
 * points to it while the hunt is on; `reached` is true once the walker stands inside it.
 * The camera point is projected like the grid was (scripts/project.ts over the same centre bbox
 * that fetch-osm stored in osm-centre.json), then moved
 * to the nearest spot the walker can reach (it may sit on a roof edge or in the river).
 */
export const photoHunt = (spotOf: (x: number, y: number) => Spot) => {
  const proj = projector(centreBbox);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(REACH * 0.6, REACH, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd45a, depthTest: false, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2; // lie flat on the ground
  ring.renderOrder = 1;
  let target: { spot: PhotoSpot; at: Spot } | undefined;

  const start = (spot: PhotoSpot) => {
    const [x, y] = proj.toXY(spot.spot.lat, spot.spot.lng);
    target = { spot, at: spotOf(x, y) };
    ring.position.set(target.at.x, 0.5, -target.at.y);
    ring.visible = true;
  };
  const stop = () => {
    target = undefined;
    ring.visible = false;
  };
  const reached = (x: number, y: number) =>
    target !== undefined && Math.hypot(target.at.x - x, target.at.y - y) < REACH;
  stop();
  return { ring, start, stop, reached, target: () => target };
};
export type PhotoHunt = ReturnType<typeof photoHunt>;
