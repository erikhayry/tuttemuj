import type * as THREE from "three";

/** The key that switches between summer and winter ("V" for vinter). */
export const WINTER_KEY = "v";

/**
 * Winter (#165): every tile shader has a `uWinter` uniform that swaps its tiles for the
 * snowy set. Uniforms are read each frame, so flipping the value is all it takes; no
 * rebuild. Returns a setter so other code (or a test) can pick the season too.
 */
export const winterToggle = (materials: THREE.ShaderMaterial[]) => {
  let winter = false;
  const set = (on: boolean) => {
    winter = on;
    for (const m of materials) if (m.uniforms.uWinter) m.uniforms.uWinter.value = on ? 1 : 0;
  };
  addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === WINTER_KEY) set(!winter);
  });
  // `?winter` in the URL starts in winter (handy for screenshots).
  if (new URLSearchParams(location.search).has("winter")) set(true);
  return set;
};
