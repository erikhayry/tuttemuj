// One built and one demolished answer per place from all pages' claims. The rule is in docs/places.md.
import type { BuildingClaim, PlaceBuildingYears, PlaceMention } from "@tuttemuj/schema";

const CONFLICT_YEARS = 5;

/** Evidence words for work on a building that already stood. */
const REBUILD =
  /återuppf|återuppbyg|nyuppbyg|omuppbyg|ombyg|tillbyg|påbyg|utbyg|(byggd?a?t?|uppför[dt]?a?) (på nytt|om\b|till\b)|renover|restaurer|förstor|förläng/i;

/** Only the first clause is about the claimed year: "uppförd …; återuppförd 1896" is not a rebuild. */
const isRebuild = (claim: BuildingClaim): boolean =>
  REBUILD.test(claim.evidence.split(";")[0] as string);

export const claimsOf = (
  place: Pick<PlaceMention, "built" | "demolished">,
  sourceUrl: string,
): BuildingClaim[] =>
  (["built", "demolished"] as const).flatMap((field) => {
    const claim = place[field];
    return claim ? [{ field, ...claim, sourceUrl }] : [];
  });

const byYear = (a: BuildingClaim, b: BuildingClaim): number =>
  a.year - b.year || a.sourceUrl.localeCompare(b.sourceUrl);

const answer = ({ year, circa, sourceUrl }: BuildingClaim) => ({
  year,
  ...(circa ? { circa } : {}),
  sourceUrl,
});

const spread = (claims: BuildingClaim[]): boolean =>
  claims.length > 1 &&
  (claims.at(-1) as BuildingClaim).year - (claims[0] as BuildingClaim).year > CONFLICT_YEARS;

/** Spread into a place: nothing when no page states a year. */
export function summarizeClaims(all: BuildingClaim[]): { buildingYears?: PlaceBuildingYears } {
  // The same page naming the place twice gives one claim.
  const claims = [
    ...new Map(all.map((c) => [`${c.field}|${c.year}|${c.circa}|${c.sourceUrl}`, c])).values(),
  ].sort((a, b) => a.field.localeCompare(b.field) || byYear(a, b));
  if (claims.length === 0) return {};
  const built = claims.filter((c) => c.field === "built");
  const demolished = claims.filter((c) => c.field === "demolished");
  const first = built.filter((c) => !isRebuild(c));
  const chosen = first.find((c) => !c.circa) ?? first[0];
  const last = demolished.at(-1);
  return {
    buildingYears: {
      claims,
      ...(chosen ? { built: answer(chosen) } : {}),
      ...(last ? { demolished: answer(last) } : {}),
      conflict: spread(built) || spread(demolished),
    },
  };
}
