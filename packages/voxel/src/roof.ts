// Roof heights for every cell of a (grown) footprint, in voxels above the eave.
// One idea covers every plan shape: the roof rises with the cell's distance from the nearest eave wall.
// - hip: every wall is an eave, so all sides slope;
// - gable/mansard: the distance across the cell's own wing (its narrower run), so each wing gets a
//   ridge and vertical gable ends. Where two wings meet, that run can cut through the other wing and
//   give a lump, so it is capped by the distance to the nearest eave wall (a long wall of a wing).
//   The cap flows round the corner: the ridges join with a valley inside and a hip outside.
import type { Roof } from "@tuttemuj/schema";
import { distanceField, type Mask, runs } from "./mask.ts";

export interface RoofCell {
  /** Voxels from the eave to the roof surface. */
  readonly rise: number;
}

/**
 * Is this border cell part of an eave (a long wall of its wing)?
 * A wall facing ±y is an eave when the wing runs along x here (it is narrower across y), and the
 * other way round for a wall facing ±x. Only border cells are asked, where the runs are reliable.
 */
export const isEave = (mask: Mask, x: number, y: number): boolean => {
  const r = runs(mask, x, y);
  const facesY = !mask.has(x, y - 1) || !mask.has(x, y + 1);
  const facesX = !mask.has(x - 1, y) || !mask.has(x + 1, y);
  return (facesY && r.runY <= r.runX) || (facesX && r.runX < r.runY);
};

export const roofHeights = (mask: Mask, roof: Roof): ReadonlyArray<RoofCell | undefined> => {
  const out: Array<RoofCell | undefined> = new Array(mask.w * mask.h).fill(undefined);
  const field =
    roof.kind === "hip" ? distanceField(mask) : distanceField(mask, (x, y) => isEave(mask, x, y));
  let deepest = 0;
  for (const d of field) deepest = Math.max(deepest, d);
  for (let y = 0; y < mask.h; y++)
    for (let x = 0; x < mask.w; x++) {
      if (!mask.has(x, y)) continue;
      // -1 means no eave could be reached (a fully enclosed cell); treat it as the ridge.
      const raw = field[y * mask.w + x] ?? 0;
      const toEave = raw < 0 ? deepest : raw;
      const r = runs(mask, x, y);
      const ownWing = r.runY <= r.runX ? r.distY : r.distX;
      const across = roof.kind === "hip" ? toEave : Math.min(ownWing, toEave);
      let rise = 0;
      switch (roof.kind) {
        case "flat":
          rise = 0;
          break;
        case "gable":
        case "hip":
          rise = across * roof.pitch;
          break;
        case "mansard": {
          // A steep lower slope over the outer fifth of the wing, then a shallow upper slope.
          const knee = Math.max(1, Math.floor(Math.min(r.runX, r.runY) / 5));
          rise =
            across <= knee
              ? across * roof.pitch
              : knee * roof.pitch + (across - knee) * (roof.pitch / 4);
          break;
        }
      }
      out[y * mask.w + x] = { rise: Math.floor(rise) };
    }
  return out;
};
