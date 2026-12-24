import * as THREE from "three";
import { buildingMesh, lights } from "./buildings.ts";
import { createView } from "./camera.ts";
import { attachControls } from "./controls.ts";
import { loadGrid } from "./grid.ts";
import { groundMesh } from "./ground.ts";
import { markerMesh, showPlace } from "./markers.ts";
import { applyTiles } from "./tiles/index.ts";

/** Draw at 1/PIXEL of screen size; CSS scales it up with `image-rendering: pixelated`. */
const PIXEL = 3;

const grid = loadGrid();
const canvas = document.querySelector<HTMLCanvasElement>(".world");
if (!canvas) throw new Error("canvas missing");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1c1c24);
const markers = markerMesh(grid.markers);
const ground = groundMesh(grid);
const buildings = buildingMesh(grid);
const tickTiles = applyTiles(grid, ground, buildings);
scene.add(ground, buildings, markers, ...lights());

// Start over the middle of the located places (roughly the town square).
const xs = grid.markers.map((m) => m.x).sort((a, b) => a - b);
const ys = grid.markers.map((m) => m.y).sort((a, b) => a - b);
const mid = (a: number[], fallback: number) => a[Math.floor(a.length / 2)] ?? fallback;
const view = createView(new THREE.Vector3(mid(xs, 1000), 0, -mid(ys, 1000)));

const raycaster = new THREE.Raycaster();
const step = attachControls(canvas, view, (e) => {
  const r = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((e.clientX - r.left) / r.width) * 2 - 1,
    -((e.clientY - r.top) / r.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, view.camera);
  const hit = raycaster.intersectObject(markers)[0];
  showPlace(hit?.instanceId === undefined ? undefined : grid.markers[hit.instanceId]);
});

const resize = () =>
  renderer.setSize(Math.ceil(innerWidth / PIXEL), Math.ceil(innerHeight / PIXEL), false);
addEventListener("resize", resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((now) => {
  step((now - last) / 1000);
  tickTiles(now);
  last = now;
  view.update(innerWidth / innerHeight);
  renderer.render(scene, view.camera);
});
