/**
 * The compass in play mode: an arrow that points to a goal (the nearest uncollected place, or
 * the photographer's spot during a hunt) with its name and distance. North is up on screen, so
 * the angle is just atan2(east, north) and CSS turns the arrow clockwise from up.
 * The DOM is only touched when the text or the angle in whole degrees changes.
 */
export const compass = () => {
  const root = document.querySelector<HTMLElement>(".compass");
  const arrow = document.querySelector<HTMLElement>(".compass__arrow");
  const label = document.querySelector<HTMLElement>(".compass__label");
  let shown = "";

  const point = (from: { x: number; y: number }, goal?: { x: number; y: number; name: string }) => {
    if (!root || !arrow || !label) return;
    if (!goal) {
      if (shown !== "none") label.textContent = "Alla platser samlade!";
      arrow.hidden = true;
      shown = "none";
      return;
    }
    const dx = goal.x - from.x;
    const dy = goal.y - from.y;
    const deg = Math.round((Math.atan2(dx, dy) * 180) / Math.PI);
    const metres = Math.round(Math.hypot(dx, dy) / 10) * 10;
    const key = `${deg}|${metres}|${goal.name}`;
    if (key === shown) return;
    shown = key;
    arrow.hidden = false;
    arrow.style.rotate = `${deg}deg`;
    label.textContent = `${goal.name} · ${metres} m`;
  };
  return { point };
};
