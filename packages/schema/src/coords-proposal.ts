// Coordinates that `/coords-propose` suggests for unlocated places (data/sources/coord-proposals.json).
// A proposal is never used as a location by itself: the coords tool shows it prefilled and the
// user confirms each one, which is what writes data/sources/manual-places.json.
import { Schema } from "effect";
import { GeoPoint } from "./gazetteer.ts";

/** Must equal `version` in .claude/skills/coords-propose/SKILL.md. */
export const COORDS_PROPOSE_VERSION = 1;

/** Where the point comes from. */
export const CoordsProposalSource = Schema.Literals([
  /** An OpenStreetMap object with the place's name, in the Nykarleby area. */
  "osm",
  /** A located place the pages put it at or next to (e.g. "the house on Topeliusesplanaden 3"). */
  "pages",
]);

/** What Claude writes to .cache/coords/proposals.json; `places:propose-save` adds the rest. */
export const CoordsProposalDraft = Schema.Struct({
  /** The gazetteer name. */
  name: Schema.NonEmptyString,
  /** Missing when Claude looked and found nothing it trusts: the place is not proposed again. */
  location: Schema.optionalKey(GeoPoint),
  source: Schema.optionalKey(CoordsProposalSource),
  /** Why this point, in our own words (never quoted page text). */
  evidence: Schema.NonEmptyString.check(Schema.isMaxLength(400)),
  /** The OSM object, e.g. https://www.openstreetmap.org/node/123. */
  osmUrl: Schema.optionalKey(
    Schema.String.check(Schema.isStartingWith("https://www.openstreetmap.org/")),
  ),
});
export type CoordsProposalDraft = typeof CoordsProposalDraft.Type;

// `Struct.fields` spreads like an object, so the saved form is the draft plus two fields (like Zod's
// `.extend()`).
export const CoordsProposal = Schema.Struct({
  ...CoordsProposalDraft.fields,
  skillVersion: Schema.Int,
  /** ISO date and time. */
  proposedAt: Schema.String,
});
export type CoordsProposal = typeof CoordsProposal.Type;
