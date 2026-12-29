import { Schema } from "effect";
import type { GazetteerKind } from "./gazetteer.ts";

/**
 * How exactly a place's single point says where it is (#412), most exact first:
 * - `exact`: one spot, such as a building, an address or a monument.
 * - `street`: somewhere along a street.
 * - `wide`: a whole village, district, island or water. Its point is only a middle, so standing on
 *   it means little, and answers about it come last.
 */
export const PlaceExtent = Schema.Literals(["exact", "street", "wide"]);
export type PlaceExtent = typeof PlaceExtent.Type;

// `Record<GazetteerKind, …>` makes the compiler complain when a new kind is added without an extent.
const EXTENT_OF_KIND: Record<GazetteerKind, PlaceExtent> = {
  address: "exact",
  building: "exact",
  farm: "exact",
  landmark: "exact",
  other: "exact",
  street: "street",
  district: "wide",
  island: "wide",
  village: "wide",
  waterbody: "wide",
};

/** The place's own `extent` (set by hand in manual-places.json), else the one its kind gives. */
export const placeExtent = (place: {
  readonly kind: GazetteerKind;
  readonly extent?: PlaceExtent | undefined;
}): PlaceExtent => place.extent ?? EXTENT_OF_KIND[place.kind];

/** For sorting: 0 is the most exact. */
export const extentRank = (extent: PlaceExtent): number => PlaceExtent.literals.indexOf(extent);
