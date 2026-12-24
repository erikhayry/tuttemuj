/**
 * Photo gems: an image the page dates and ties to exactly one located place, that Jev says is a
 * photo. Score (docs/gamification.md): year < 1900 +4, else < 1950 +2; on only 1 page +2;
 * buildingVisible > 0.7 +1; camera point (#131) +2. The #85 image gem score (+3) has no data yet.
 */
import type { GemCandidate, GemScorePart } from "@tuttemuj/schema";
import type { GemContext } from "./context.ts";

const FIRST_PHOTO_YEAR = 1840;

export function photoCandidates(ctx: GemContext): GemCandidate[] {
  const out: GemCandidate[] = [];
  for (const page of ctx.pages) {
    if (ctx.sensitive.page(page)) continue;
    const urls = ctx.imagesOf.get(page.sourceUrl) ?? [];
    for (const fact of page.images ?? []) {
      // Before 1840 there were no photos here: the year is what the image shows (a church built
      // 1708, photographed 1958) or it is a drawing. Not an old-photo gem.
      if (fact.year === undefined || fact.year < FIRST_PHOTO_YEAR) continue;
      const ids = [...new Set(fact.places.flatMap((n) => ctx.placeIdsFor(page, n)))];
      if (ids.length !== 1) continue;
      const imageUrl = urls[fact.image - 1];
      const c = imageUrl ? ctx.classOf.get(imageUrl) : undefined;
      if (!imageUrl || !c || "skipped" in c || c.photo <= 0.5) continue;
      const place = ctx.located.get(ids[0] as string);
      if (!place) continue;

      const camera = ctx.cameraOf.get(imageUrl);
      const parts: GemScorePart[] = [];
      if (fact.year < 1900) parts.push({ label: "bild före 1900", points: 4 });
      else if (fact.year < 1950) parts.push({ label: "bild före 1950", points: 2 });
      if ((ctx.pagesPerImage.get(imageUrl) ?? 0) <= 1)
        parts.push({ label: "bara på 1 sida", points: 2 });
      if (c.buildingVisible > 0.7) parts.push({ label: "byggnad syns", points: 1 });
      if (camera) parts.push({ label: "fotografens plats känd", points: 2 });
      out.push({
        kind: "photo",
        placeId: place.id,
        point: camera ?? place.location,
        sourceUrl: page.sourceUrl,
        imageUrl,
        why: `En gammal bild härifrån, ${fact.year}`,
        score: Math.min(
          10,
          parts.reduce((n, p) => n + p.points, 0),
        ),
        parts,
      });
    }
  }
  // The oldest dated photo at a place gets the stronger line.
  const oldest = new Map<string, number>();
  for (const c of out) oldest.set(c.placeId, Math.min(oldest.get(c.placeId) ?? 9999, yearOf(c)));
  return out.map((c) =>
    yearOf(c) === oldest.get(c.placeId)
      ? { ...c, why: `Den äldsta bilden härifrån, ${yearOf(c)}` }
      : c,
  );
}

const yearOf = (c: GemCandidate): number => Number(c.why.slice(-4));
