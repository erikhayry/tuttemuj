/**
 * Where the player wants to walk: WASD/arrows, plus a touch joystick on phones.
 * `read()` returns a vector of length ≤ 1 (x east, y north).
 */
export const playInput = () => {
  const keys = new Set<string>();
  addEventListener("keydown", (e) => keys.add(e.key.toLowerCase()));
  addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  addEventListener("blur", () => keys.clear());

  const stick = { x: 0, y: 0 };
  const base = document.querySelector<HTMLElement>(".joystick");
  const knob = document.querySelector<HTMLElement>(".joystick__knob");
  if (base && knob) {
    const reach = () => base.clientWidth / 2;
    const track = (e: PointerEvent) => {
      const r = base.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > reach()) {
        dx = (dx / len) * reach();
        dy = (dy / len) * reach();
      }
      knob.style.translate = `${dx}px ${dy}px`;
      stick.x = dx / reach();
      stick.y = -dy / reach(); // screen down is south
    };
    const release = () => {
      knob.style.translate = "";
      stick.x = 0;
      stick.y = 0;
    };
    base.addEventListener("pointerdown", (e) => {
      base.setPointerCapture(e.pointerId);
      track(e);
    });
    base.addEventListener("pointermove", (e) => {
      if (base.hasPointerCapture(e.pointerId)) track(e);
    });
    base.addEventListener("pointerup", release);
    base.addEventListener("pointercancel", release);
  }

  const read = () => {
    const has = (...k: string[]) => k.some((key) => keys.has(key));
    let x = stick.x + (has("d", "arrowright") ? 1 : 0) - (has("a", "arrowleft") ? 1 : 0);
    let y = stick.y + (has("w", "arrowup") ? 1 : 0) - (has("s", "arrowdown") ? 1 : 0);
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  };
  return { read };
};
