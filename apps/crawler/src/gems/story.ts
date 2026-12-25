/**
 * Story gems: a page with a story pitch we wrote at extraction, about a located place.
 * Score (docs/gamification.md): pitch high +4 (medium +1); pageType story +2; place has ≤ 10 pages
 * +2 (hidden); people named +1; ≥ 2 pages agree (a character is on another page too) +1.
 */
import { type GemCandidate, type GemScorePart, normalizeName } from "@tuttemuj/schema";
import type { GemContext } from "./context.ts";

export function storyCandidates(ctx: GemContext): GemCandidate[] {
  const out: GemCandidate[] = [];
  for (const page of ctx.pages) {
    const pitch = page.comicCandidate;
    if (!pitch || (page.pageType !== "story" && page.pageType !== "article")) continue;
    if (ctx.sensitive.page(page)) continue;

    // The places the pitch is set in; if it names none that are located, the page's own places,
    // but only when there are at most two (a page that lists many places is not *about* them).
    let ids = [...new Set(pitch.places.flatMap((n) => ctx.placeIdsFor(page, n)))];
    if (ids.length === 0) {
      ids = [...new Set(page.places.flatMap((p) => ctx.placeIdsFor(page, p.name)))];
      if (ids.length > 2) continue;
    }

    const people = pitch.characters.length > 0 ? pitch.characters : page.people.map((p) => p.name);
    const agrees = people.some((n) => (ctx.pagesPerPerson.get(normalizeName(n)) ?? 0) >= 2);
    for (const placeId of ids.sort()) {
      const place = ctx.located.get(placeId);
      if (!place) continue;
      const parts: GemScorePart[] = [
        pitch.potential === "high"
          ? { label: "berättelse: hög", points: 4 }
          : { label: "berättelse: medel", points: 1 },
      ];
      if (page.pageType === "story") parts.push({ label: "sidtyp berättelse", points: 2 });
      if (place.pages.length <= 10) parts.push({ label: "dold plats (≤ 10 sidor)", points: 2 });
      if (people.length > 0) parts.push({ label: "personer nämns", points: 1 });
      if (agrees) parts.push({ label: "person på flera sidor", points: 1 });
      out.push({
        kind: "story",
        placeId,
        point: place.location,
        sourceUrl: page.sourceUrl,
        why: pitch.pitch,
        score: Math.min(
          10,
          parts.reduce((n, p) => n + p.points, 0),
        ),
        parts,
      });
    }
  }
  return out;
}
