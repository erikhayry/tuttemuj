import type { View } from "./camera.ts";

/**
 * WASD/arrows and drag pan, wheel zooms, T toggles the tilt. Returns a per-frame step.
 * While `isFree()` is false (play mode) dragging and clicks are ignored; the caller skips `step`.
 */
export const attachControls = (
  canvas: HTMLCanvasElement,
  view: View,
  onClick: (e: PointerEvent) => void,
  isFree: () => boolean = () => true,
) => {
  const keys = new Set<string>();
  addEventListener("keydown", (e) => {
    keys.add(e.key.toLowerCase());
    if (e.key.toLowerCase() === "t") view.state.tilt = view.state.tilt > 0 ? 0 : 0.45;
  });
  addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

  let drag: { x: number; y: number; moved: number } | undefined;
  canvas.addEventListener("pointerdown", (e) => {
    if (!isFree()) return;
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const scale = view.state.viewWidth / canvas.clientWidth;
    view.state.target.x -= (e.clientX - drag.x) * scale;
    view.state.target.z -= (e.clientY - drag.y) * scale;
    drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (drag && drag.moved < 5) onClick(e);
    drag = undefined;
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const f = e.deltaY > 0 ? 1.15 : 1 / 1.15;
      view.state.viewWidth = Math.min(3000, Math.max(120, view.state.viewWidth * f));
    },
    { passive: false },
  );

  return (dt: number) => {
    const speed = view.state.viewWidth * 0.8 * dt;
    const t = view.state.target;
    if (keys.has("w") || keys.has("arrowup")) t.z -= speed;
    if (keys.has("s") || keys.has("arrowdown")) t.z += speed;
    if (keys.has("a") || keys.has("arrowleft")) t.x -= speed;
    if (keys.has("d") || keys.has("arrowright")) t.x += speed;
  };
};
