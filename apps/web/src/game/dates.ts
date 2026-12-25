import type { IsoDate } from "@tuttemuj/schema";

/** The day on the visitor's own clock, `2026-12-25`. Read at the edges (main.ts, Commands). */
export const isoDate = (date: Date): IsoDate =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");

const dayBefore = (day: IsoDate): IsoDate => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return isoDate(new Date(y, m - 1, d - 1));
};

/** Days in a row, ending today or yesterday, with at least one opened answer. */
export const streak = (activeDays: ReadonlyArray<IsoDate>, today: IsoDate): number => {
  const days = new Set(activeDays);
  let day = days.has(today) ? today : dayBefore(today);
  let count = 0;
  while (days.has(day)) {
    count++;
    day = dayBefore(day);
  }
  return count;
};
