/**
 * Photo gems: a dated photo tied to exactly one located place. Score (docs/gamification.md):
 * year < 1900 +4, else < 1950 +2; on only 1 page +2; building visible +1; camera point (#131) +2;
 * flagged as a gem by the image review (#117) +3.
 *
 * The year and the place come from the page's image fact; when the page gives none, from the image
 * scene (#131): its decade and the places the page ties the image to (`via: "page"`). A page year
 * 30+ years from the scene's decade is the article's year, so the decade wins (#358). A review
 * (#117) wins over Jev's scores, as in `isShowableImage`.
 */
import {
  type GemCandidate,
  type GemScorePart,
  type ImageFact,
  imageYear,
  type PageExtraction,
} from "@tuttemuj/schema";
import type { GemContext } from "./context.ts";
import { viewpointOf } from "./viewpoint.ts";

const FIRST_PHOTO_YEAR = 1840;
/** Scene kinds that can be an old photo of a place. Drawings, maps and documents are not. */
const PHOTO_KINDS = new Set(["photo", "postcard", "portrait"]);

type Photo = GemCandidate & { year: number | undefined; circa: boolean };

/** One image on a page as a scored candidate, or undefined when it cannot be a photo gem. */
function candidate(
  ctx: GemContext,
  page: PageExtraction,
  imageUrl: string,
  fact: ImageFact | undefined,
): Photo | undefined {
  const scene = ctx.sceneOf.get(imageUrl);
  if (scene && !PHOTO_KINDS.has(scene.kind)) return undefined;

  // Before 1840 there were no photos here: the year is what the image shows (a church built 1708,
  // photographed 1958) or it is a drawing. Not an old-photo gem. An image the review flagged as a
  // gem needs no year: someone looked at it and found it worth a walk.
  const review = ctx.reviewOf.get(imageUrl);
  // A page year that clashes with the decade we saw in the picture is the article's, not the
  // photo's (#358): `imageYear` then takes the scene's decade.
  const when = imageYear(fact?.year, scene);
  const year = when?.year;
  const circa = when?.circa ?? true;
  if (year !== undefined && year < FIRST_PHOTO_YEAR) return undefined;
  if (year === undefined && !review?.gem) return undefined;

  let ids = [...new Set((fact?.places ?? []).flatMap((n) => ctx.placeIdsFor(page, n)))];
  if (ids.length !== 1 && scene)
    ids = [
      ...new Set(
        scene.places.flatMap((p) => (p.via === "page" ? (ctx.placeIdByName(p.name) ?? []) : [])),
      ),
    ];
  const place = ids.length === 1 ? ctx.located.get(ids[0] as string) : undefined;
  if (!place) return undefined;

  const c = ctx.classOf.get(imageUrl);
  let building: boolean;
  if (review) {
    if (!review.photo) return undefined;
    building = review.buildingVisible;
  } else {
    if (!c || "skipped" in c || c.photo <= 0.5) return undefined;
    building = c.buildingVisible > 0.7;
  }

  // A camera at a named viewpoint stands on the spot itself, not on a guessed distance (#219).
  const viewpoint = scene?.camera ? viewpointOf(ctx.viewpoints, scene.camera) : undefined;
  const camera = viewpoint?.location ?? scene?.camera?.location;
  const parts: GemScorePart[] = [];
  if (year !== undefined && year < 1900) parts.push({ label: "bild före 1900", points: 4 });
  else if (year !== undefined && year < 1950) parts.push({ label: "bild före 1950", points: 2 });
  if ((ctx.pagesPerImage.get(imageUrl) ?? 0) <= 1)
    parts.push({ label: "bara på 1 sida", points: 2 });
  if (building) parts.push({ label: "byggnad syns", points: 1 });
  if (camera) parts.push({ label: "fotografens plats känd", points: 2 });
  if (review?.gem) parts.push({ label: "pärla i bildgranskningen", points: 3 });
  return {
    kind: "photo",
    placeId: place.id,
    point: camera ?? place.location,
    ...(viewpoint ? { viewpointId: viewpoint.id } : {}),
    sourceUrl: page.sourceUrl,
    imageUrl,
    why: review?.gemReason ?? "",
    score: Math.min(
      10,
      parts.reduce((n, p) => n + p.points, 0),
    ),
    parts,
    year,
    circa,
  };
}

export function photoCandidates(ctx: GemContext): GemCandidate[] {
  const out: Photo[] = [];
  for (const page of ctx.pages) {
    if (ctx.sensitive.page(page)) continue;
    const urls = ctx.imagesOf.get(page.sourceUrl) ?? [];
    urls.forEach((imageUrl, i) => {
      const fact = page.images?.find((f) => f.image === i + 1);
      const c = candidate(ctx, page, imageUrl, fact);
      if (c) out.push(c);
    });
  }
  // The oldest dated photo at a place gets the stronger line. A year from the scene is a decade.
  const oldest = new Map<string, number>();
  for (const c of out)
    if (c.year !== undefined)
      oldest.set(c.placeId, Math.min(oldest.get(c.placeId) ?? 9999, c.year));
  return out.map(({ year, circa, ...c }) => {
    if (year === undefined) return { ...c, why: `En bild härifrån: ${lowerFirst(c.why)}` };
    const when = circa ? `ca ${year}-talet` : `${year}`;
    const line =
      year === oldest.get(c.placeId)
        ? `Den äldsta bilden härifrån, ${when}`
        : `En gammal bild härifrån, ${when}`;
    // A review's gem reason is our own words about what the picture shows (never the caption).
    return { ...c, why: c.why ? `${line}: ${lowerFirst(c.why)}` : line };
  });
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
