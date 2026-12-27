import type { Spot } from "../api/services/Api.ts";
import { CopyPosition, SetPosition } from "./command.ts";
import { DevDef } from "./model.ts";

/** Metres per degree of latitude; a degree of longitude is this times cos(latitude). */
const M_PER_DEG = 111_320;

/** A step of `north` and `east` metres from `at` (flat earth: fine for a town). */
const walk = (at: Spot, north: number, east: number): Spot => ({
  lat: at.lat + north / M_PER_DEG,
  lng: at.lng + east / (M_PER_DEG * Math.cos((at.lat * Math.PI) / 180)),
});

// Every move ends the same way: the new position goes in the Model (so the map follows) and,
// through `SetPosition`, into the simulated GPS (so the app follows).
export const update = {
  ClickedToggle: DevDef.update("ClickedToggle", ($) => $.evolve({ open: !$.model.open })),

  MovedOnMap: DevDef.update("MovedOnMap", ($, { position }) =>
    $.evolve({ position, copied: false }).run(SetPosition.make({ position })),
  ),

  PressedWalk: DevDef.update("PressedWalk", ($, { north, east }) => {
    const position = walk($.model.position, north, east);
    return $.evolve({ position, copied: false }).run(SetPosition.make({ position }));
  }),

  ToggledOverlay: DevDef.update("ToggledOverlay", ($, { overlay, checked }) =>
    $.evolve({ overlays: { ...$.model.overlays, [overlay]: checked } }),
  ),

  ClickedCopy: DevDef.update("ClickedCopy", ($) =>
    $.model.open ? $.run(CopyPosition.make({ position: $.model.position })) : $.model,
  ),

  Copied: DevDef.update("Copied", ($) => $.evolve({ copied: true })),
};
