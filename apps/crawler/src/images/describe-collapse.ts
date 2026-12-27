/**
 * `--brief` lists one entry per point (#350). The gazetteer often holds several names at one point
 * (brostugan, brostugubacken, brostuguberget…): each used to be its own `nearby` or `pagePlaces`
 * entry with the same coordinates. Now the entries at one point become one: the main name, plus at
 * most AKA_MAX other gazetteer names in `aka`. Every name shown is still a gazetteer name, so
 * `images:describe-save` accepts it; a dropped alias is accepted too, it is just not printed.
 * Coordinates are rounded to 6 decimals (about 0.1 m), far finer than any camera point needs.
 */

/** At most this many other names per point: enough to recognise the place, short enough to scan. */
export const AKA_MAX = 2;

type Pointed = { lat: number; lng: number; osmCentre?: unknown };

/** 6 decimals: about 0.1 m north–south. The gazetteer has points with 15 decimals. */
export const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** A point (and its OSM centre, if any) with rounded coordinates. */
const rounded = <P extends Pointed>(p: P): P => {
  const centre = p.osmCentre as { lat: number; lng: number } | undefined;
  return {
    ...p,
    lat: round6(p.lat),
    lng: round6(p.lng),
    ...(centre
      ? { osmCentre: { ...centre, lat: round6(centre.lat), lng: round6(centre.lng) } }
      : {}),
  };
};

const pointKey = (p: Pointed) => `${p.lat},${p.lng}`;

/**
 * The main entry at a point: one with an OSM building centre first (a building, not a hill named
 * after it), then the shortest gazetteer name ("brostugan" before "brostugubacken"), then the
 * first in list order (nearest first for `nearby`).
 */
const mainOf = <P extends Pointed>(group: readonly P[], name: (p: P) => string): P =>
  group.reduce((best, p) => {
    const osm = Number(Boolean(p.osmCentre)) - Number(Boolean(best.osmCentre));
    if (osm !== 0) return osm > 0 ? p : best;
    return name(p).length < name(best).length ? p : best;
  });

/**
 * Collapse entries that share a point, keeping the order of each point's first entry. `name` gives
 * an entry's gazetteer name (`gazetteer` for page places, `name` for nearby ones).
 */
export function collapseByPoint<P extends Pointed>(
  items: readonly P[],
  name: (p: P) => string,
): (P & { aka?: string[] })[] {
  const groups = new Map<string, P[]>();
  for (const p of items.map(rounded)) {
    const group = groups.get(pointKey(p));
    if (group) group.push(p);
    else groups.set(pointKey(p), [p]);
  }
  return [...groups.values()].map((group) => {
    const main = mainOf(group, name);
    const aka = [...new Set(group.map(name))].filter((n) => n !== name(main)).slice(0, AKA_MAX);
    return aka.length > 0 ? { ...main, aka } : main;
  });
}
