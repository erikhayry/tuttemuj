import type { TileName } from "./atlas.ts";

type Style = { roof: TileName; wall: TileName };

/** A stable pseudo-random number per building id, so a house keeps its colours. */
const hash = (b: number) => (Math.imul(b, 2654435761) >>> 0) / 4294967296;

const gableColours = ["Red", "Red", "Black", "Grey"] as const;
const houseWalls = ["wallRed", "wallRed", "wallOchre", "wallOchre", "wallWhite"] as const;

/**
 * Roof and wall for one building. Heights stand for type (see the README): churches get a
 * grey tin gable and white walls, apartment blocks flat roofs and plaster, houses a red,
 * black or grey gable over red or yellow ochre boards. The ridge runs along the long side.
 */
export const styleFor = (b: number, storeys: number, wideEastWest: boolean): Style => {
  const h = hash(b);
  const dir = wideEastWest ? "Ew" : "Ns";
  if (storeys >= 6) return { roof: `roofGable${dir}Grey`, wall: "wallWhite" };
  if (storeys >= 3)
    return {
      roof: h < 0.5 ? "roofFlatGrey" : "roofFlatBlack",
      wall: h < 0.7 ? "wallGrey" : "wallWhite",
    };
  const colour = gableColours[Math.floor(h * gableColours.length)] ?? "Red";
  const wall = houseWalls[Math.floor(((h * 7919) % 1) * houseWalls.length)] ?? "wallRed";
  return { roof: `roofGable${dir}${colour}`, wall };
};
