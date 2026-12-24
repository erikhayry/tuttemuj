// The rules of issue #121 that decide which building is which place: the building's name, else the
// footprint around the point, else a clearly nearest building. Anything unclear is left unlinked.
import { normalizeName, type PlaceEntity, type PlaceOsmLink } from "@tuttemuj/schema";
import type { OsmElement } from "./osm-buildings.ts";
import { distanceToBuilding } from "./osm-geometry.ts";

/** A building farther than this is never linked by distance. */
const NEAR_M = 15;
const SEARCH_M = 40;
/** A name match farther than this is another house of the same name. */
const NAME_M = 100;

type Match = Pick<PlaceOsmLink, "osmType" | "osmId" | "match" | "distanceM" | "evidence">;
export type Decision = { link: Match } | { reason: string };

const namesOf = (p: PlaceEntity) =>
  new Set([p.name, ...p.aliases, ...p.gazetteerNames].map(normalizeName));

const osmNames = (b: OsmElement): string[] =>
  ["name", "old_name", "alt_name"].flatMap((key) => b.tags?.[key]?.split(";") ?? []);

const matching = (b: OsmElement, names: Set<string>) =>
  osmNames(b).find((n) => names.has(normalizeName(n)));

export function matchPlace(
  place: PlaceEntity,
  buildings: readonly OsmElement[],
  others: readonly PlaceEntity[],
): Decision {
  const at = place.location;
  if (!at) return { reason: "The place has no coordinates." };
  const near = buildings
    .map((b) => ({ b, d: distanceToBuilding(at, b) }))
    .filter((n) => n.d <= NAME_M)
    .sort((a, z) => a.d - z.d || a.b.id - z.b.id);
  const [first, second] = near;
  const link = (n: { b: OsmElement; d: number }, match: Match["match"], evidence: string) => ({
    link: {
      osmType: n.b.type,
      osmId: n.b.id,
      match,
      distanceM: Math.round(n.d),
      evidence,
    },
  });

  const names = namesOf(place);
  const named = near.find((n) => matching(n.b, names));
  if (named) {
    const name = matching(named.b, names);
    // Standing inside one house while the name is on another, farther one: a person must look.
    if (first && first.d === 0 && named.d > NEAR_M)
      return {
        reason: `Point is inside one building, but OSM's "${name}" (${Math.round(named.d)} m) also matches a name; conflicting.`,
      };
    const where = named.d === 0 ? "contains the point" : `${Math.round(named.d)} m from the point`;
    return link(named, "name", `OSM name "${name}" matches the place name or an alias; ${where}.`);
  }

  if (!first || first.d > SEARCH_M)
    return { reason: `No OSM building within ${SEARCH_M} m of the point.` };
  if (first.d > NEAR_M)
    return {
      reason: `Nearest OSM building is ${Math.round(first.d)} m away (over ${NEAR_M} m); the point may be rough.`,
    };

  const osmName = first.b.tags?.name;
  const owner = others.find((o) => o.id !== place.id && matching(first.b, namesOf(o)));
  if (owner)
    return {
      reason: `The building at the point is named "${osmName}" in OSM, a name of ${owner.id}; conflicting.`,
    };
  if (osmName)
    return {
      reason: `The building at the point is named "${osmName}" in OSM; not clear it is the same building.`,
    };

  const tag = `building=${first.b.tags?.building}`;
  if (first.d === 0) {
    const later = first.b.tags?.int_name;
    const note = later ? ` OSM int_name is ${later} (a later use).` : "";
    return link(first, "contains-point", `Building footprint (${tag}) contains the point.${note}`);
  }
  if (second && (second.d < 2 * first.d || second.d - first.d < 5))
    return {
      reason: `Two buildings about as near (${Math.round(first.d)} m and ${Math.round(second.d)} m); not clear which.`,
    };
  const next =
    second && second.d <= SEARCH_M ? `${Math.round(second.d)} m away` : `over ${SEARCH_M} m away`;
  return link(
    first,
    "nearest-building",
    `Nearest building (${tag}) is ${Math.round(first.d)} m from the point; the next is ${next}.`,
  );
}
