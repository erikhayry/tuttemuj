import * as THREE from "three";
import { buildingMesh, lights } from "./buildings.ts";
import { createView } from "./camera.ts";
import { attachControls } from "./controls.ts";
import { loadGrid } from "./grid.ts";
import { groundMesh } from "./ground.ts";
import { attachHistory } from "./history/mode.ts";
import { markerLayer, showPlace } from "./markers.ts";
import { loadModels } from "./models.ts";
import { createPlay, type Play } from "./play/index.ts";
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
const markers = markerLayer(grid.markers);
const ground = groundMesh(grid);
const buildings = buildingMesh(grid);
const tiles = applyTiles(grid, ground, buildings.mesh);
scene.add(ground, buildings.mesh, markers.mesh, ...lights());

const history = attachHistory(buildings.hide, tiles.clearGround);

// Voxel models load in the background; their buildings' boxes show until then.
const t0 = performance.now();
loadModels(grid.models).then((models) => {
  for (const { mesh } of models.meshes) scene.add(mesh);
  history.setModels(models.meshes); // shows/hides models and their boxes for the slider's year
  const ms = Math.round(performance.now() - t0);
  console.info(`voxel models: ${models.meshes.length}, ${models.triangles} triangles, ${ms} ms`);
});

// Start over the middle of the located places (roughly the town square).
const xs = grid.markers.map((m) => m.x).sort((a, b) => a - b);
const ys = grid.markers.map((m) => m.y).sort((a, b) => a - b);
const mid = (a: number[], fallback: number) => a[Math.floor(a.length / 2)] ?? fallback;
// `?model=<slug>` starts over that voxel model instead (handy for checking one).
const focus = grid.models.find((m) => m.slug === new URLSearchParams(location.search).get("model"));
const view = createView(
  focus
    ? new THREE.Vector3(focus.x, 0, -focus.y)
    : new THREE.Vector3(mid(xs, 1000), 0, -mid(ys, 1000)),
);

// Free camera (fly over, click markers) or play mode (walk and pick up places, #172).
let play: Play | undefined;
let playing = false;
const modeButton = document.querySelector<HTMLButtonElement>(".mode");
const setPlaying = async (on: boolean) => {
  play ??= await createPlay(grid, scene, view, params.get("play") ?? undefined); // built on first use, then kept
  playing = on;
  if (on) play.enter();
  else play.exit();
  markers.mesh.visible = !on;
  document.body.classList.toggle("is-playing", on);
  if (modeButton) modeButton.textContent = on ? "Fri kamera" : "Spela";
};
modeButton?.addEventListener("click", () => void setPlaying(!playing));
addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "p") void setPlaying(!playing);
});
const params = new URLSearchParams(location.search);
if (params.has("play")) void setPlaying(true);

const raycaster = new THREE.Raycaster();
const step = attachControls(
  canvas,
  view,
  (e) => {
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, view.camera);
    const hit = raycaster.intersectObject(markers.mesh)[0];
    showPlace(hit?.instanceId === undefined ? undefined : grid.markers[hit.instanceId]);
  },
  () => !playing,
);

const resize = () =>
  renderer.setSize(Math.ceil(innerWidth / PIXEL), Math.ceil(innerHeight / PIXEL), false);
addEventListener("resize", resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000); // cap, so a hidden tab doesn't teleport the walker
  if (playing) play?.step(dt, now);
  else step(dt);
  tiles.tick(now);
  last = now;
  view.update(innerWidth / innerHeight);
  markers.update(view.state.viewWidth);
  renderer.render(scene, view.camera);
});
