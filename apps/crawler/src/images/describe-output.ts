/**
 * What `images:describe-next` prints for one image (docs/images-describe.md). Pure, so the format can
 * be checked without fetching anything.
 *
 * The full form adds the page title and the image's alt text: page words, for a human reading along.
 * `--brief` (#267) leaves them out and keeps only derived data (paths, URLs, located places, the
 * page's facts for the image, flags), so an agent's output stays small and never holds page text.
 * It also adds the image's queue `tier` and `lowered: true` when the image was ranked lower in its
 * tier (indoor or modern, #327), so a batch report can count camera points per tier (#335).
 * Under `--brief`, gazetteer names that share one point are one entry with an `aka` list (#350).
 * A `maybeCopyOf` image also gets `maybeCopyPlaces` (#397): the place names of that described row.
 */
import type { GazetteerEntry, GeoPoint, ImageClassification } from "@tuttemuj/schema";
import type { PlaceTarget } from "../entities/place-target.ts";
import { type DescribeCandidate, type LocatedPlace, tier } from "./describe-candidates.ts";
import { collapseByPoint } from "./describe-collapse.ts";
import { lowered, namesCameraSpot } from "./describe-hints.ts";
import { nearbyPlaces, pageAnchor, tallLandmarksNearAny } from "./describe-nearby.ts";

/** An OSM building centroid for a gazetteer name (`centre` in data/sources/place-osm.json). */
export type OsmCentre = { lat: number; lng: number; osm: string };

export type DescribeOutputContext = {
  jpgPath: string;
  entries: readonly GazetteerEntry[];
  osmCentres: Readonly<Record<string, OsmCentre>>;
  colourHint: boolean;
  maybeCopyOf?: string;
  /** The place names of the `maybeCopyOf` row (#397), so the describer need not look them up. */
  copyPlaces?: readonly string[];
  /** Likely not of Nykarleby (`offsite`, describe-offsite.ts, #397): ranked last in its tier. */
  offsite?: boolean;
  brief: boolean;
  /** A name to its gazetteer main name, or undefined (`canonicalName`, gazetteer/canonical.ts). */
  canonical: (name: string) => string | undefined;
  /** place-exclusions.json for this page's links (`placeTarget`, entities/place-target.ts, #321). */
  target: PlaceTarget;
  /** Jev's answers for the image (data/images.jsonl), for `tier` and `lowered` under `--brief`. */
  classification: ImageClassification | undefined;
};

/** One `fact.places` entry and the gazetteer place it maps to (#314). */
export type FactPlace = { name: string; gazetteer: string; located?: true; excluded?: true };

/**
 * Each place the page's fact names, with the gazetteer main name it maps to (#314): the page place's
 * geocoded name when it has coordinates, else its name or an alternate name in the gazetteer
 * (unlocated), else `unmatched`. Shows at a glance which page names `images:describe-save` accepts.
 * place-exclusions.json applies (#321): a moved link shows the place it is moved to, a removed
 * link shows `unmatched` with `excluded: true` (#370), so a batch report does not take it for a
 * missing alias (KYRKTUPP: "Barnhemmet" is removed from kyrktupp.htm on purpose).
 */
const factPlaces = (c: DescribeCandidate, ctx: DescribeOutputContext): FactPlace[] =>
  (c.fact?.places ?? []).map((name) => {
    const place = c.page.places.find((p) => p.name === name);
    const hit = place?.geo
      ? place.geo.gazetteerName
      : [name, ...(place?.alternateNames ?? [])].map(ctx.canonical).find(Boolean);
    const gazetteer = hit === undefined ? undefined : ctx.target(c.page.sourceUrl, hit);
    if (gazetteer === undefined)
      return hit === undefined
        ? { name, gazetteer: "unmatched" }
        : { name, gazetteer: "unmatched", excluded: true };
    const located =
      gazetteer === hit ? place?.geo : ctx.entries.find((e) => e.name === gazetteer)?.location;
    return located ? { name, gazetteer, located: true } : { name, gazetteer };
  });

type PagePlace = DescribeCandidate["page"]["places"][number];
type WithOsm = <P extends { lat: number; lng: number }>(p: P, name: string) => P;

/**
 * One located page place for `pagePlaces`, with `gazetteer` the name `images:describe-save` accepts.
 * place-exclusions.json applies (#325): a removed link is dropped, a moved link shows the place it
 * is moved to, at that place's point (dropped when that place has no coordinates).
 */
const pagePlace = (p: PagePlace, pageUrl: string, ctx: DescribeOutputContext, withOsm: WithOsm) => {
  if (!p.geo) return [];
  const gazetteer = ctx.target(pageUrl, p.geo.gazetteerName);
  if (gazetteer === undefined) return [];
  const point =
    gazetteer === p.geo.gazetteerName
      ? p.geo
      : ctx.entries.find((e) => e.name === gazetteer)?.location;
  if (!point) return [];
  return [withOsm({ name: p.name, gazetteer, lat: point.lat, lng: point.lng }, gazetteer)];
};

/** `--brief` keeps only the closest nearby places (#271): enough to name what is in view. */
const BRIEF_NEARBY = 8;

/**
 * Places near the image's first located place (else the page's, `pageAnchor`, #365): the 15 closest
 * within 400 m (`--brief`: 8), then every tall landmark within 1.5 km that is not among them (#282,
 * #292): they are seen from far away. With the page's anchor as centre, a tall landmark within 1.5 km
 * of any located page place counts too (#370): the anchor is only a guess at where the photo is.
 */
const nearbyFor = (
  entries: readonly GazetteerEntry[],
  centre: GeoPoint,
  brief: boolean,
  alsoNear: readonly GeoPoint[],
): LocatedPlace[] => {
  const closest = nearbyPlaces(entries, centre, 400, brief ? BRIEF_NEARBY : undefined);
  const seen = new Set(closest.map((p) => p.name));
  const tall = tallLandmarksNearAny(entries, centre, alsoNear);
  return [...closest, ...tall.filter((p) => !seen.has(p.name))];
};

/** At most this many `maybeCopyPlaces` names: enough to compare, short enough for `--brief`. */
const COPY_PLACES = 8;

/**
 * Where the image sat in the queue (#335): its `tier`, `lowered` when indoor or modern (#327), and
 * `offsite` when it is likely not of Nykarleby (#397).
 */
const queueRank = (c: DescribeCandidate, ctx: DescribeOutputContext) => ({
  tier: tier(c, ctx.classification),
  ...(lowered(c, ctx.classification) > 0 ? { lowered: true as const } : {}),
  ...(ctx.offsite ? { offsite: true as const } : {}),
});

export function describeOutput(c: DescribeCandidate, ctx: DescribeOutputContext) {
  const withOsm = <P extends { lat: number; lng: number }>(p: P, name: string) => {
    const centre = ctx.osmCentres[name];
    return centre ? { ...p, osmCentre: centre } : p;
  };
  const pagePlaces = c.page.places.flatMap((p) => pagePlace(p, c.page.sourceUrl, ctx, withOsm));
  // No located place in the image's facts: measure from the page's located places (#365).
  const own = c.located[0];
  const centre = own ?? pageAnchor(pagePlaces);
  const nearby = centre
    ? nearbyFor(ctx.entries, centre, ctx.brief, own ? [] : pagePlaces).map((n) =>
        withOsm(n, n.name),
      )
    : [];
  return {
    url: c.image.url,
    pageUrl: c.page.sourceUrl,
    jpgPath: ctx.jpgPath,
    ...(ctx.brief ? {} : { pageTitle: c.page.title }),
    pageType: c.page.pageType,
    ...(!ctx.brief && c.image.alt ? { alt: c.image.alt } : {}),
    ...(c.fact ? { fact: c.fact, factPlaces: factPlaces(c, ctx) } : {}),
    pagePlaces: ctx.brief ? collapseByPoint(pagePlaces, (p) => p.gazetteer) : pagePlaces,
    nearby: ctx.brief ? collapseByPoint(nearby, (n) => n.name) : nearby,
    namesSpot: namesCameraSpot(c),
    ...(ctx.colourHint ? { colourHint: true } : {}),
    ...(ctx.maybeCopyOf ? { maybeCopyOf: ctx.maybeCopyOf } : {}),
    ...(ctx.maybeCopyOf && ctx.copyPlaces?.length
      ? { maybeCopyPlaces: ctx.copyPlaces.slice(0, COPY_PLACES) }
      : {}),
    ...(ctx.brief ? queueRank(c, ctx) : {}),
  };
}
