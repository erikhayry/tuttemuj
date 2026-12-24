import type { WorldMarker } from "@tuttemuj/schema";
import * as THREE from "three";
import { markerColour } from "./palette.ts";

/** Share of the view width two shown markers keep apart; closer ones give way to the busier place. */
const SPACING = 0.06;

/**
 * One tall yellow block per located place, instanced so a click can tell which one it hit.
 * `update(viewWidth)` thins them by zoom: places mentioned on the most pages claim their spot
 * first, and a marker hides while a busier one is closer than SPACING of the view. Zoomed out
 * only the big places show; zoom in and the rest appear. Blocks grow when zoomed out to stay visible.
 */
export const markerLayer = (markers: ReadonlyArray<WorldMarker>) => {
  const geo = new THREE.BoxGeometry(4, 14, 4).translate(0, 7, 0);
  const mesh = new THREE.InstancedMesh(
    geo,
    new THREE.MeshBasicMaterial({ color: markerColour }),
    markers.length,
  );
  const rank = markers
    .map((_, i) => i)
    .sort((a, b) => markerPages(markers, b) - markerPages(markers, a));
  const m = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0); // a zero-size block: not drawn, not hit
  let lastWidth = 0;
  let shown = 0;

  const update = (viewWidth: number) => {
    if (viewWidth === lastWidth) return shown;
    lastWidth = viewWidth;
    const min = viewWidth * SPACING;
    const size = Math.max(1, viewWidth / 450);
    const kept: WorldMarker[] = [];
    for (const i of rank) {
      const p = markers[i] as WorldMarker;
      const free = kept.every((k) => Math.hypot(k.x - p.x, k.y - p.y) >= min);
      if (free) kept.push(p);
      mesh.setMatrixAt(i, free ? m.makeScale(size, size, size).setPosition(p.x, 0, -p.y) : hidden);
    }
    mesh.instanceMatrix.needsUpdate = true;
    // The ray test uses the bounding sphere, which must follow the moved instances.
    mesh.computeBoundingSphere();
    shown = kept.length;
    return shown;
  };
  return { mesh, update };
};

const markerPages = (markers: ReadonlyArray<WorldMarker>, i: number) => markers[i]?.pages ?? 0;

/** Show the clicked place's name and a link to its page, or hide the panel. */
export const showPlace = (place: WorldMarker | undefined) => {
  const panel = document.querySelector<HTMLElement>(".panel");
  const name = document.querySelector<HTMLElement>(".panel__name");
  const link = document.querySelector<HTMLAnchorElement>(".panel__link");
  if (!panel || !name || !link) return;
  panel.hidden = !place;
  if (!place) return;
  name.textContent = place.name;
  // The card parts belong to play mode (play/card.ts); a free-camera click shows only the name.
  for (const el of document.querySelectorAll<HTMLElement>(".panel__line, .panel__photo"))
    el.hidden = true;
  link.href = place.sourceUrl;
};
