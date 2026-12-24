import type * as THREE from "three";
import type { View } from "../camera.ts";
import type { Grid } from "../grid.ts";
import { showCard } from "./card.ts";
import { loadPickups, type Pickup } from "./cards.ts";
import { challengePanel } from "./challenge.ts";
import { loadChallenges } from "./challenge-data.ts";
import { compass } from "./compass.ts";
import { playInput } from "./input.ts";
import { photoHunt } from "./photo-hunt.ts";
import { pickupLayer } from "./pickups.ts";
import { loadAnswers, loadCollected, saveCollected } from "./saved.ts";
import { type Direction, walkerSprite } from "./sprite.ts";
import { mover } from "./walk.ts";

/** Walking speed in metres per second (a brisk jog: the town is about 2 km across). */
const SPEED = 28;
const PLAY_ZOOM = 170;

/**
 * Play mode (#172): a walker you steer around the town, picking up the located places.
 * Built once on first `enter`; `exit` hides it again. `step` runs every frame while playing.
 */
export const createPlay = async (grid: Grid, scene: THREE.Scene, view: View, startId?: string) => {
  // Cards, quiz and photo spots load together; `Promise.all` waits for both like in plain JS.
  const [pickups, data] = await Promise.all([loadPickups(grid.markers), loadChallenges()]);
  const collected = loadCollected();
  const answers = loadAnswers();
  const walk = mover(grid);
  const layer = pickupLayer(pickups, collected, walk.nearestFree);
  const hunt = photoHunt(walk.nearestFree);
  const arrow = compass();
  const walker = walkerSprite();
  const input = playInput();
  const counter = document.querySelector<HTMLElement>(".counter");

  // Grid metres: x east, y north. In the scene north is -z.
  // `?play=<placeId>` starts a few steps east of that place; otherwise where the camera is.
  const at = grid.markers.find((m) => m.id === startId);
  const pos = at
    ? walk.nearestFree(at.x + 10, at.y)
    : walk.nearestFree(view.state.target.x, -view.state.target.z);
  view.state.target.set(pos.x, 0, -pos.y);
  let dir: Direction = "down";
  let walked = 0;
  let current: Pickup | undefined;
  let freeZoom = view.state.viewWidth;

  const count = () => {
    const right = [...answers.values()].filter(Boolean).length;
    if (counter)
      counter.textContent = `${collected.size} / ${pickups.length} platser · ${right} rätt`;
  };
  const challenges = challengePanel(data, answers, hunt, () => collected.size, count);

  const step = (dt: number, now: number) => {
    const v = input.read();
    if (v.x !== 0 || v.y !== 0) {
      walk.move(pos, v.x * SPEED * dt, v.y * SPEED * dt);
      dir = Math.abs(v.x) > Math.abs(v.y) ? (v.x > 0 ? "right" : "left") : v.y > 0 ? "up" : "down";
      walked += SPEED * dt * Math.hypot(v.x, v.y);
    }
    walker.set(dir, Math.floor(walked / 3) % 2 === 0 ? 0 : 1);
    walker.sprite.position.set(pos.x, 0, -pos.y);
    // The camera eases toward the walker instead of snapping, which feels smoother.
    const t = view.state.target;
    t.x += (pos.x - t.x) * Math.min(1, dt * 6);
    t.z += (-pos.y - t.z) * Math.min(1, dt * 6);
    layer.tick(now);

    // The compass points to the photo hunt's ring while one is on, else to the nearest new place.
    const goal = hunt.target();
    if (goal) {
      arrow.point(pos, { ...goal.at, name: "Fotografens plats" });
      if (hunt.reached(pos.x, pos.y)) challenges?.huntDone();
    } else {
      const next = layer.nearestOpen(pos.x, pos.y);
      arrow.point(pos, next && { ...next.at, name: next.pickup.card.name });
    }

    const hit = layer.near(pos.x, pos.y);
    if (hit !== current) {
      current = hit;
      if (hit) {
        const isNew = !collected.has(hit.marker.id);
        if (isNew) {
          collected.add(hit.marker.id);
          saveCollected(collected);
          layer.paint();
          count();
        }
        showCard(hit, isNew);
        challenges?.offer(hit);
      }
    }
  };

  const enter = () => {
    scene.add(layer.mesh, walker.sprite, hunt.ring);
    freeZoom = view.state.viewWidth;
    view.state.viewWidth = PLAY_ZOOM;
    current = undefined;
    showCard(undefined);
    challenges?.offer(undefined);
    count();
  };
  const exit = () => {
    scene.remove(layer.mesh, walker.sprite, hunt.ring);
    view.state.viewWidth = freeZoom;
    hunt.stop();
    showCard(undefined);
    challenges?.offer(undefined);
  };
  return { enter, exit, step };
};
export type Play = Awaited<ReturnType<typeof createPlay>>;
