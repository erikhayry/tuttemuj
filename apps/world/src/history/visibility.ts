import type { WorldHistory, WorldModel } from "@tuttemuj/schema";

/** What stands in a given year: boxes to hide and voxel models to draw. */
export type Visibility = {
  hiddenBuildings: ReadonlySet<number>;
  shownModels: ReadonlySet<string>;
};

/**
 * The rules of historic mode (#171), as a pure function of the year:
 * - A box whose place was built after `year` is hidden. Unknown years: always shown.
 * - A voxel model shows from its built year (its own, else its footprint's) until its gone year.
 * - A model's own box is hidden while the model stands. For a historic (gone) model, that box is
 *   the building that came after it, so it appears only from the gone year on.
 */
export const visibleAt = (
  year: number,
  history: WorldHistory,
  models: ReadonlyArray<WorldModel>,
): Visibility => {
  const builtOf = new Map(history.buildings.map((b) => [b.building, b.built]));
  const hiddenBuildings = new Set<number>();
  for (const [building, built] of builtOf) if (built > year) hiddenBuildings.add(building);

  const shownModels = new Set<string>();
  for (const m of models) {
    const built = m.years?.built ?? builtOf.get(m.buildings[0] ?? 0);
    const gone = m.years?.gone;
    const stands = (built === undefined || built <= year) && (gone === undefined || year < gone);
    if (stands) shownModels.add(m.slug);
    // A model that isn't built yet hides its box too: it is the same building.
    const boxHidden = m.historic ? gone === undefined || year < gone : true;
    if (boxHidden) for (const b of m.buildings) hiddenBuildings.add(b);
  }
  return { hiddenBuildings, shownModels };
};
