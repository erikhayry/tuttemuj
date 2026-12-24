// Roof heights for every cell of a (grown) footprint, in voxels above the eave.
// One idea covers every plan shape: the roof rises with the cell's distance from the edge.
// - gable/mansard measure that distance across each wing (the narrower run), so the ridge follows the wing;
// - hip measures it in every direction, which gives a hipped cross or L roof for free.
import type { Roof } from "@tuttemuj/schema";
import { distanceField, type Mask, runs } from "./mask.ts";

export interface RoofCell {
  /** Voxels from the eave to the roof surface. */
  readonly rise: number;
  /** For gable roofs: true when the ridge runs along x (gable ends face ±x). */
  readonly ridgeAlongX: boolean;
}

export const roofHeights = (mask: Mask, roof: Roof): ReadonlyArray<RoofCell | undefined> => {
  const out: Array<RoofCell | undefined> = new Array(mask.w * mask.h).fill(undefined);
  const field = roof.kind === "hip" ? distanceField(mask) : undefined;
  for (let y = 0; y < mask.h; y++)
    for (let x = 0; x < mask.w; x++) {
      if (!mask.has(x, y)) continue;
      const r = runs(mask, x, y);
      const ridgeAlongX = r.runY <= r.runX;
      const across = ridgeAlongX ? r.distY : r.distX;
      const narrow = ridgeAlongX ? r.runY : r.runX;
      let rise = 0;
      switch (roof.kind) {
        case "flat":
          rise = 0;
          break;
        case "gable":
          rise = across * roof.pitch;
          break;
        case "hip":
          rise = (field?.[y * mask.w + x] ?? 0) * roof.pitch;
          break;
        case "mansard": {
          // Steep lower slope for the outer fifth of the wing, then a shallow upper slope.
          const knee = Math.max(1, Math.floor(narrow / 5));
          rise =
            across <= knee
              ? across * roof.pitch
              : knee * roof.pitch + (across - knee) * (roof.pitch / 4);
          break;
        }
      }
      out[y * mask.w + x] = { rise: Math.floor(rise), ridgeAlongX };
    }
  return out;
};
