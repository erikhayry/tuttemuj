/** The first year on the slider: the town was founded in 1620, but no stated building is older than 1700. */
export const FIRST_YEAR = 1700;
export const THIS_YEAR = new Date().getFullYear();

/**
 * Wire the year slider in index.html. Calls `onYear` at once with the start value (today) and
 * again on every move. `datedCount` goes into the legend so it is clear how few years are known.
 */
export const attachSlider = (datedCount: number, onYear: (year: number) => void) => {
  const input = document.querySelector<HTMLInputElement>(".history__year");
  const label = document.querySelector<HTMLElement>(".history__label");
  const legend = document.querySelector<HTMLElement>(".history__legend");
  if (!input || !label || !legend) return;
  input.min = String(FIRST_YEAR);
  input.max = String(THIS_YEAR);
  // `?year=1850` starts there (handy for screenshots and links).
  const start = Number(new URLSearchParams(location.search).get("year"));
  input.value = String(start >= FIRST_YEAR && start <= THIS_YEAR ? start : THIS_YEAR);
  legend.textContent = `${datedCount} hus med känt byggår. Hus utan känt byggår visas alltid.`;
  const update = () => {
    const year = Number(input.value);
    label.textContent = year === THIS_YEAR ? "Idag" : String(year);
    onYear(year);
  };
  input.addEventListener("input", update);
  // Arrow keys move the slider, not the camera, while it has focus.
  input.addEventListener("keydown", (e) => e.stopPropagation());
  update();
};
