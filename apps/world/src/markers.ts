import type { WorldMarker } from "@tuttemuj/schema";
import * as THREE from "three";
import { markerColour } from "./palette.ts";

/** One tall yellow block per located place, instanced so a click can tell which one it hit. */
export const markerMesh = (markers: ReadonlyArray<WorldMarker>) => {
  const geo = new THREE.BoxGeometry(4, 14, 4).translate(0, 7, 0);
  const mesh = new THREE.InstancedMesh(
    geo,
    new THREE.MeshBasicMaterial({ color: markerColour }),
    markers.length,
  );
  const m = new THREE.Matrix4();
  markers.forEach((p, i) => {
    mesh.setMatrixAt(i, m.makeTranslation(p.x, 0, -p.y));
  });
  return mesh;
};

/** Show the clicked place's name and a link to its page, or hide the panel. */
export const showPlace = (place: WorldMarker | undefined) => {
  const panel = document.querySelector<HTMLElement>(".panel");
  const name = document.querySelector<HTMLElement>(".panel__name");
  const link = document.querySelector<HTMLAnchorElement>(".panel__link");
  if (!panel || !name || !link) return;
  panel.hidden = !place;
  if (!place) return;
  name.textContent = place.name;
  link.href = place.sourceUrl;
};
