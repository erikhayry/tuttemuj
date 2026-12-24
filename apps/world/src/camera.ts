import * as THREE from "three";

/** Orthographic camera looking down at `target`, optionally tilted so south walls show. */
export const createView = (start: THREE.Vector3) => {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 5000);
  camera.up.set(0, 0, -1); // north is up on screen
  const state = { target: start.clone(), viewWidth: 450, tilt: 0.45 };

  const update = (aspect: number) => {
    const halfW = state.viewWidth / 2;
    const halfH = halfW / aspect;
    Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    camera.updateProjectionMatrix();
    const dist = 1500;
    camera.position.set(
      state.target.x,
      dist * Math.cos(state.tilt),
      state.target.z + dist * Math.sin(state.tilt),
    );
    camera.lookAt(state.target);
  };
  return { camera, state, update };
};
export type View = ReturnType<typeof createView>;
