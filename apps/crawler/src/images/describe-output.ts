/**
 * What `images:describe-next` prints for one image (docs/images-describe.md). Pure, so the format can
 * be checked without fetching anything.
 *
 * The full form adds the page title and the image's alt text: page words, for a human reading along.
 * `--brief` (#267) leaves them out and keeps only derived data (paths, URLs, located places, the
 * page's facts for the image, flags), so an agent's output stays small and never holds page text.
 */
import type { GazetteerEntry } from "@tuttemuj/schema";
import {
  type DescribeCandidate,
  type LocatedPlace,
  nearbyPlaces,
  tallLandmarksNear,
} from "./describe-candidates.ts";
import { namesCameraSpot } from "./describe-hints.ts";

/** An OSM building centroid for a gazetteer name (`centre` in data/sources/place-osm.json). */
export type OsmCentre = { lat: number; lng: number; osm: string };

export type DescribeOutputContext = {
  jpgPath: string;
  entries: readonly GazetteerEntry[];
  osmCentres: Readonly<Record<string, OsmCentre>>;
  colourHint: boolean;
  maybeCopyOf?: string;
  brief: boolean;
};

/** `--brief` keeps only the closest nearby places (#271): enough to name what is in view. */
const BRIEF_NEARBY = 8;

/**
 * Places near the image's first located place. `--brief` keeps the 8 closest within 400 m, then adds
 * every tall landmark within 1.5 km that is not among them (#282): they are seen from far away.
 */
const nearbyFor = (
  entries: readonly GazetteerEntry[],
  centre: LocatedPlace,
  brief: boolean,
): LocatedPlace[] => {
  if (!brief) return nearbyPlaces(entries, centre, 400);
  const closest = nearbyPlaces(entries, centre, 400, BRIEF_NEARBY);
  const seen = new Set(closest.map((p) => p.name));
  return [...closest, ...tallLandmarksNear(entries, centre).filter((p) => !seen.has(p.name))];
};

export function describeOutput(c: DescribeCandidate, ctx: DescribeOutputContext) {
  const withOsm = <P extends { lat: number; lng: number }>(p: P, name: string) => {
    const centre = ctx.osmCentres[name];
    return centre ? { ...p, osmCentre: centre } : p;
  };
  const centre = c.located[0];
  return {
    url: c.image.url,
    pageUrl: c.page.sourceUrl,
    jpgPath: ctx.jpgPath,
    ...(ctx.brief ? {} : { pageTitle: c.page.title }),
    pageType: c.page.pageType,
    ...(!ctx.brief && c.image.alt ? { alt: c.image.alt } : {}),
    ...(c.fact ? { fact: c.fact } : {}),
    pagePlaces: c.page.places.flatMap((p) =>
      // `gazetteer` is the name `images:describe-save` accepts for this place.
      p.geo
        ? [
            withOsm(
              { name: p.name, gazetteer: p.geo.gazetteerName, lat: p.geo.lat, lng: p.geo.lng },
              p.geo.gazetteerName,
            ),
          ]
        : [],
    ),
    nearby: centre ? nearbyFor(ctx.entries, centre, ctx.brief).map((n) => withOsm(n, n.name)) : [],
    namesSpot: namesCameraSpot(c),
    ...(ctx.colourHint ? { colourHint: true } : {}),
    ...(ctx.maybeCopyOf ? { maybeCopyOf: ctx.maybeCopyOf } : {}),
  };
}
