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

/**
 * Does the caption say where the photo was taken from? Only the image's own alt text counts, not the
 * page title: titles like "Brev från hembygden" are story names, not camera spots (#208). Only
 * phrases that name a spot: "från X mot Y", "utsikt från", "vy från", "taget/tagen från",
 * "sett/sedd från", or a compass direction ("mot nordost"), which gives the bearing.
 */
const W = "(?![a-zåäö])"; // a word end, so "från" does not match "frånvaro"
const SPOT = new RegExp(
  [
    `(^|[^a-zåäö])från${W}(?! +(år +)?\\d).{2,60}?[^a-zåäö]mot${W}`,
    `(^|[^a-zåäö])(utsikt|vy|vyn|taget|tagen|tagna|sett|sedd|sedda) +från${W}`,
    `(^|[^a-zåäö])mot +(norr|söder|öster|väster|nordost|nordväst|sydost|sydväst)${W}`,
    `(^|[^a-zåäö])(norr|söder|öster|väster|nordost|nordväst|sydost|sydväst)ifrån${W}`,
    `(^|[^a-zåäö])i +riktning +mot${W}`,
  ].join("|"),
  "i",
);
export const namesCameraSpot = (c: Pick<DescribeCandidate, "image">): boolean =>
  SPOT.test(c.image.alt ?? "");

/**
 * Does the caption or page title hint at a colourised copy (#148, #213)? "kolorerad", "färglagd" or
 * "AI" as a word. Only a hint: Claude still decides `colourised` by looking.
 */
const COLOUR = /kolorer|färglag/i;
const AI = /(^|[^A-Za-zÅÄÖåäö])AI($|[^A-Za-zÅÄÖåäö])/; // capitals only, so not part of a word
export const hintsColourised = (c: Pick<DescribeCandidate, "image" | "page">): boolean =>
  [c.image.alt ?? "", c.page.title].some((t) => COLOUR.test(t) || AI.test(t));

/**
 * Is the photo old (before 1950)? The page's year for the image, or else a year in the caption
 * ("1920-talet", "år 1935"). Photo gems need old photos with camera points (#203, #208).
 */
const OLD_YEAR = /(^|[^0-9])(18[0-9]{2}|19[0-4][0-9])($|[^0-9])/;
export const isOldPhoto = (c: Pick<DescribeCandidate, "image" | "fact">): boolean =>
  c.fact?.year !== undefined ? c.fact.year < 1950 : OLD_YEAR.test(c.image.alt ?? "");

/** A stable shuffle: the same images come up every run, spread over many pages and sections. */
const hash = (s: string) => createHash("sha1").update(s).digest("hex");

/** The photo's year: the page's year for the image, or else the first year in the caption. */
const YEAR = /(^|[^0-9])(1[89][0-9]{2}|20[0-2][0-9])($|[^0-9])/;
export const photoYear = (c: Pick<DescribeCandidate, "image" | "fact">): number | undefined => {
  if (c.fact?.year !== undefined) return c.fact.year;
  const m = YEAR.exec(c.image.alt ?? "");
  return m ? Number(m[2]) : undefined;
};

/**
 * Does Jev see a building or street view rather than people (#215)? `buildingVisible` > 0.7 and
 * `peopleSubject` < 0.5: these are the images a camera point can be worked out for.
 */
export const isBuildingView = (c: ImageClassification | undefined): boolean =>
  // `in` narrows the union: failed classifications have no scores.
  c !== undefined && "buildingVisible" in c && c.buildingVisible > 0.7 && c.peopleSubject < 0.5;

/**
 * Tall landmarks you can take a bearing on from far away (#217): church, bell tower, water tower,
 * Normen, Storbron and the power station. Gazetteer names, not page words.
 */
const TALL =
  /^(kyrkan|sankta birgitta kyrkan|klockstapeln|vattentornet|nykarleby vattentorn|normen|storbron|kraftverket|nykarleby kraftverk)$/;
export const hasTwoLandmarkFix = (c: Pick<DescribeCandidate, "located">): boolean => {
  // Two page names can resolve to the same gazetteer place: count distinct places.
  const names = new Set(c.located.map((p) => p.gazetteer ?? p.name));
  return names.size > 1 && [...names].some((n) => TALL.test(n));
};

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
 * Showable images not described yet, at most one per page, in `rank` order. Within a rank older
 * photos come first (no year last), then a stable shuffled order.
 */
export function describeCandidates(opts: {
  pages: readonly PageExtraction[];
  frontier: readonly FrontierEntry[];
  classes: ReadonlyMap<string, ImageClassification>;
  done: ReadonlySet<string>;
}): DescribeCandidate[] {
  const imagesByPage = new Map(opts.frontier.map((e) => [e.url, e.images ?? []]));
  const rankOf = (c: DescribeCandidate) => rank(c, opts.classes.get(c.image.url));
  const yearOf = (c: DescribeCandidate) => photoYear(c) ?? 9999;
  const order = (a: DescribeCandidate, b: DescribeCandidate) =>
    rankOf(a) - rankOf(b) ||
    yearOf(a) - yearOf(b) ||
    hash(a.image.url).localeCompare(hash(b.image.url));
  const out: DescribeCandidate[] = [];
  // The same image is often on several pages: hand it out once (#131).
  const seen = new Set<string>();
  for (const page of opts.pages) {
    const images = imagesByPage.get(page.sourceUrl) ?? [];
    const options = images.flatMap((image, i): DescribeCandidate[] => {
      const c = opts.classes.get(image.url);
      if (!c || !isShowableImage(c) || opts.done.has(image.url) || seen.has(image.url)) return [];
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
  return out.sort(order);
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
