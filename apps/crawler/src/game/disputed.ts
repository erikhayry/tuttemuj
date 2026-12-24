/**
 * Is a page's event one the pages disagree on (data/derived/event-conflicts.json, #181)? The game
 * never asks about such a fact. An event is in a conflict when its title matches the conflict's
 * `titlePattern`, in a year the conflict names, and it belongs there: a listed page tells it, or it
 * is at one of the conflict's places.
 */
import type { EventConflict } from "@tuttemuj/schema";

export type DisputedEvent = {
  readonly title: string;
  readonly year: number;
  readonly sourceUrl: string;
  readonly placeIds: readonly string[];
};

export type IsDisputed = (event: DisputedEvent) => boolean;

export const disputedEvents = (conflicts: readonly EventConflict[]): IsDisputed => {
  const rules = conflicts.map((c) => ({
    title: new RegExp(c.titlePattern, "iu"),
    // A "what" conflict has no dates: its year is in the id ("stadsbranden-1858-radhuset").
    years: new Set(c.versions.flatMap((v) => v.date?.year ?? Number(c.id.match(/\d{4}/)?.[0]))),
    urls: new Set<string>(c.versions.flatMap((v) => v.sourceUrls)),
    placeIds: new Set(c.placeIds),
    // A town-wide event (the 1858 fire) or one about a person only: the title is enough.
    anywhere: c.placeIds.length === 0 || c.placeIds.includes("nykarleby"),
  }));
  return (e) =>
    rules.some(
      (r) =>
        r.years.has(e.year) &&
        r.title.test(e.title) &&
        (r.anywhere || r.urls.has(e.sourceUrl) || e.placeIds.some((p) => r.placeIds.has(p))),
    );
};
