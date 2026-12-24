import type { GroundType } from "@tuttemuj/schema";

type Tags = Readonly<Record<string, string>>;

/** Storeys per OSM building type. OSM has no levels or heights in the centre (#102). */
const storeysByType: Record<string, number> = {
  church: 6,
  cathedral: 6,
  chapel: 3,
  apartments: 3,
  house: 1,
  detached: 1,
  semidetached_house: 1,
  terrace: 1,
  cabin: 1,
  shed: 1,
  garage: 1,
  garages: 1,
  hut: 1,
  roof: 1,
  carport: 1,
  greenhouse: 1,
  barn: 1,
  boathouse: 1,
};

/** First match wins: OSM levels, OSM height, type default, else 2 storeys. */
export const storeysOf = (tags: Tags): number => {
  const levels = Number.parseFloat(tags["building:levels"] ?? "");
  if (levels > 0) return Math.round(levels);
  const height = Number.parseFloat(tags.height ?? "");
  if (height > 0) return Math.max(1, Math.round(height / 3));
  if (tags.amenity === "place_of_worship") return 6;
  return storeysByType[tags.building ?? ""] ?? 2;
};

/** Area ground type for a polygon feature, or undefined if it is not an area we draw. */
export const areaGround = (tags: Tags): GroundType | undefined => {
  if (tags.natural === "water" || tags.waterway === "riverbank" || tags.water) return "water";
  if (tags.natural === "wood" || tags.landuse === "forest") return "forest";
  if (tags.natural === "sand" || tags.natural === "beach") return "sand";
  if (
    tags.leisure ||
    ["grass", "meadow", "recreation_ground", "cemetery"].includes(tags.landuse ?? "")
  )
    return "grass";
  return undefined;
};

/** Half-width in metres of a drawn line, and its ground type. */
export const lineStyle = (tags: Tags): { ground: GroundType; halfWidthM: number } | undefined => {
  const hw = tags.highway;
  if (tags.waterway === "river") return { ground: "water", halfWidthM: 20 };
  if (tags.waterway === "stream" || tags.waterway === "canal" || tags.waterway === "ditch")
    return { ground: "water", halfWidthM: 2 };
  if (!hw) return undefined;
  if (["footway", "path", "cycleway", "steps", "pedestrian", "track", "bridleway"].includes(hw))
    return { ground: "path", halfWidthM: 1.5 };
  if (["primary", "secondary", "trunk"].includes(hw)) return { ground: "road", halfWidthM: 5 };
  if (["tertiary", "residential", "unclassified", "living_street"].includes(hw))
    return { ground: "road", halfWidthM: 4 };
  if (hw === "service") return { ground: "road", halfWidthM: 2 };
  return undefined;
};
