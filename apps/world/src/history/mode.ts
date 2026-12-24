import { WorldHistory, type WorldModel } from "@tuttemuj/schema";
import { Schema } from "effect";
import type * as THREE from "three";
import historyJson from "../../data/history.json";
import { attachSlider } from "./slider.ts";
import { visibleAt } from "./visibility.ts";

// Validate the file at the boundary, like grid.json.
const history = Schema.decodeUnknownSync(WorldHistory)(historyJson);

type Loaded = ReadonlyArray<{ model: WorldModel; mesh: THREE.Mesh }>;

/**
 * Historic mode (#171): a year slider that hides buildings not built yet and shows gone
 * buildings' voxel models only within their years. `hide` is the box mesh's hide function.
 * Call `setModels` once the voxel models have loaded; until then only the boxes follow the year.
 * `clearGround` gets the buildings with nothing standing on them (no box, no model), so their
 * grey building ground can be painted as grass.
 */
export const attachHistory = (
  hide: (buildings: ReadonlySet<number>) => void,
  clearGround: (buildings: ReadonlySet<number>) => void = () => {},
) => {
  let year = new Date().getFullYear();
  let loaded: Loaded = [];
  const apply = () => {
    const v = visibleAt(
      year,
      history,
      loaded.map((l) => l.model),
    );
    for (const { model, mesh } of loaded) mesh.visible = v.shownModels.has(model.slug);
    hide(v.hiddenBuildings);
    // Under a standing model the building ground stays; only truly empty footprints turn to grass.
    const underModels = new Set(
      loaded.filter((l) => v.shownModels.has(l.model.slug)).flatMap((l) => l.model.buildings),
    );
    clearGround(new Set([...v.hiddenBuildings].filter((b) => !underModels.has(b))));
  };
  attachSlider(history.buildings.length, (y) => {
    year = y;
    apply();
  });
  return {
    setModels: (models: Loaded) => {
      loaded = models;
      apply();
    },
  };
};
