import { createHash } from "node:crypto";
import type {
  FrontierEntry,
  GazetteerEntry,
  GeoPoint,
  ImageClassification,
  ImageFact,
  ImageRef,
  PageExtraction,
} from "@tuttemuj/schema";
import { isShowableImage } from "@tuttemuj/schema";
import {
  hasTwoLandmarkFix,
  isBuildingView,
  isOldPhoto,
  namesCameraSpot,
  photoYear,
} from "./describe-hints.ts";
import { mixRuns } from "./describe-mix.ts";

/** A located place, as handed to the skill. */
export type LocatedPlace = {
  name: string;
  lat: number;
  lng: number;
  metres?: number;
  /** The gazetteer name the page place resolved to. */
  gazetteer?: string;
};

/** One image `/images-describe` may look at, with the page facts about it. */
export type DescribeCandidate = {
  image: ImageRef;
  page: PageExtraction;
  /** The page's facts for this image (`ImageFact`), when it has any. */
  fact?: ImageFact;
  /** Places the page ties to the image that have coordinates. */
  located: LocatedPlace[];
};

const located = (page: PageExtraction, names: readonly string[]): LocatedPlace[] =>
  page.places.flatMap((p) =>
    names.includes(p.name) && p.geo
      ? [{ name: p.name, lat: p.geo.lat, lng: p.geo.lng, gazetteer: p.geo.gazetteerName }]
      : [],
  );

/** A stable shuffle: the same images come up every run, spread over many pages and sections. */
const hash = (s: string) => createHash("sha1").update(s).digest("hex");

/**
 * The queue rank, lowest first: captions that name the camera spot, then (#217) images tied to two
 * or more located places with at least one tall landmark, building views first, then (#215) one
 * located place (building views first), then several places, then old photos, then the rest.
 */
const rank = (c: DescribeCandidate, cls: ImageClassification | undefined): number => {
  if (namesCameraSpot(c)) return 0;
  const building = isBuildingView(cls);
  if (hasTwoLandmarkFix(c)) return building ? 1 : 2;
  if (c.located.length === 1) return building ? 3 : 4;
  if (c.located.length > 1) return building ? 5 : 6;
  return isOldPhoto(c) ? 7 : 8;
};

/**
 * A page with this many images described already is a series (e.g. ~10 near-identical Storbron 2019
 * construction photos on one page, #273): it goes behind every other page, so one page does not
 * fill a run after run.
 */
const SERIES = 3;

/**
 * Showable images not described yet, at most one per page, in `rank` order. Within a rank, pages
 * with none described yet come first (#273), then older photos (no year last), then a stable
 * shuffled order. Pages that are a series (`SERIES`) go last, except captions that name the spot.
 * Last, `mixRuns` interleaves site sections and places within each run of 10 (#309).
 *
 * `queued` is the real queue size (#273): every showable image not described yet, counted once.
 * `candidates.length` counts pages, so it only drops when a page's last image is described.
 */
export function describeCandidates(opts: {
  pages: readonly PageExtraction[];
  frontier: readonly FrontierEntry[];
  classes: ReadonlyMap<string, ImageClassification>;
  done: ReadonlySet<string>;
  /** Described images per page URL. */
  describedPerPage?: ReadonlyMap<string, number>;
}): { candidates: DescribeCandidate[]; queued: number } {
  const imagesByPage = new Map(opts.frontier.map((e) => [e.url, e.images ?? []]));
  const described = (c: DescribeCandidate) => opts.describedPerPage?.get(c.page.sourceUrl) ?? 0;
  const series = (c: DescribeCandidate) => (described(c) >= SERIES && !namesCameraSpot(c) ? 1 : 0);
  const rankOf = (c: DescribeCandidate) => rank(c, opts.classes.get(c.image.url));
  const yearOf = (c: DescribeCandidate) => photoYear(c) ?? 9999;
  const order = (a: DescribeCandidate, b: DescribeCandidate) =>
    series(a) - series(b) ||
    rankOf(a) - rankOf(b) ||
    Math.min(described(a), 1) - Math.min(described(b), 1) ||
    yearOf(a) - yearOf(b) ||
    hash(a.image.url).localeCompare(hash(b.image.url));
  const out: DescribeCandidate[] = [];
  // The same image is often on several pages: hand it out once (#131), and count it once.
  const seen = new Set<string>();
  const queued = new Set<string>();
  for (const page of opts.pages) {
    const images = imagesByPage.get(page.sourceUrl) ?? [];
    const options = images.flatMap((image, i): DescribeCandidate[] => {
      const c = opts.classes.get(image.url);
      if (!c || !isShowableImage(c) || opts.done.has(image.url)) return [];
      queued.add(image.url);
      if (seen.has(image.url)) return [];
      // `ImageFact.image` is the image's position in the page's image list plus one.
      const fact = page.images?.find((f) => f.image === i + 1);
      return [
        { image, page, ...(fact ? { fact } : {}), located: located(page, fact?.places ?? []) },
      ];
    });
    const best = options.sort(order)[0];
    if (best) {
      out.push(best);
      seen.add(best.image.url);
    }
  }
  // Then interleave sections and places so a run of 10 is not one series (#309, describe-mix.ts).
  return { candidates: mixRuns(out.sort(order)), queued: queued.size };
}

/** Rough metres between two points: fine at Nykarleby's latitude for a few kilometres. */
export const metresBetween = (a: GeoPoint, b: GeoPoint): number => {
  const dLat = (b.lat - a.lat) * 111_320;
  const dLng = (b.lng - a.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.round(Math.hypot(dLat, dLng));
};

/** Located gazetteer places within `radius` metres of a point, nearest first. */
export function nearbyPlaces(
  entries: readonly GazetteerEntry[],
  at: GeoPoint,
  radius = 400,
  max = 15,
): LocatedPlace[] {
  return entries
    .flatMap((e) => {
      if (!e.location || e.kind === "address") return [];
      const metres = metresBetween(at, e.location);
      return metres <= radius ? [{ name: e.name, ...e.location, metres }] : [];
    })
    .sort((a, b) => (a.metres ?? 0) - (b.metres ?? 0))
    .slice(0, max);
}

/**
 * Tall landmarks seen from far across town (#282). `--brief` adds them to `nearby` on top of the
 * closest places, so a camera point is not blocked when Storbron or the water tower is in view but
 * more than 8 places away. Gazetteer names.
 */
export const TALL_LANDMARKS = ["storbron", "vattentornet", "kyrkan", "klockstapeln", "normen"];

/** Located tall landmarks within `radius` metres of a point, nearest first. */
export const tallLandmarksNear = (
  entries: readonly GazetteerEntry[],
  at: GeoPoint,
  radius = 1500,
): LocatedPlace[] =>
  nearbyPlaces(
    entries.filter((e) => TALL_LANDMARKS.includes(e.name)),
    at,
    radius,
    TALL_LANDMARKS.length,
  );
