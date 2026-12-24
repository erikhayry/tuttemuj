import { blank, each, rng, set, type Tile, tileNoise, transpose } from "./draw.ts";

/** Winter tiles: the same places under snow. Shadows are cool blue, lit from the north-west. */

/** Open snow: soft drifts from noise, a few sparkles. */
export const snow = (): Tile => {
  const t = blank("white");
  const n = tileNoise(201);
  const r = rng(202);
  each((x, y) => {
    if (n(x, y) < 0.3) set(t, x, y, "snow0");
    if (r() < 0.03) set(t, x, y, "snow0");
  });
  return t;
};

/** Spruces under snow: dark green crowns with white tops and a blue shadow to the south-east. */
export const snowForest = (): Tile => {
  const t = snow();
  const crowns = [
    [3, 3, 3],
    [11, 5, 3.5],
    [6, 11, 3],
    [14, 13, 2.5],
  ] as const;
  // Shadows first, then crowns on top, so no shadow falls across a crown.
  const disc = (dxy: number, f: (x: number, y: number, dx: number, dy: number) => void) => {
    for (const [cx, cy, rad] of crowns)
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++)
          if (Math.hypot(dx, dy) <= rad) f(cx + dx + dxy, cy + dy + dxy, dx, dy);
  };
  disc(1, (x, y) => set(t, x, y, "snow1"));
  disc(0, (x, y, dx, dy) => {
    const lit = -dx - dy;
    set(t, x, y, lit > 3 ? "white" : lit > -1 ? "grass2" : "grass1");
  });
  return t;
};

/** A ploughed road: grey packed snow with two darker wheel tracks along x and y. */
export const snowRoad = (): Tile => {
  const t = blank("stone0");
  const r = rng(211);
  each((x, y) => {
    if (r() < 0.3) set(t, x, y, r() < 0.5 ? "stone1" : "snow0");
    if (x === 5 || x === 10 || y === 5 || y === 10) set(t, x, y, r() < 0.7 ? "asphalt2" : "grey0");
  });
  return t;
};

/** A trodden path: snow with footprints and some sand strewn for grip. */
export const snowPath = (): Tile => {
  const t = blank("white");
  const r = rng(221);
  each((x, y) => {
    if (r() < 0.25) set(t, x, y, r() < 0.6 ? "snow0" : "earth1");
  });
  return t;
};

/** River ice: pale blue with white snow streaks and dark cracks. */
export const ice = (): Tile => {
  const t = blank("water3");
  const n = tileNoise(231);
  const r = rng(232);
  each((x, y) => {
    if (n(x, y) > 0.62) set(t, x, y, "white");
    else if (n(x, y) < 0.25) set(t, x, y, "water2");
  });
  let x = 2;
  for (let y = 0; y < 16; y++) {
    set(t, x, y, "water1");
    x += r() < 0.4 ? 1 : 0;
  }
  return t;
};

/** A snowy gable, ridge north–south: white lit west slope, blue shade east, dark eaves. */
export const snowGableNs = (): Tile => {
  const t = blank("white");
  each((x, y) => {
    const west = x < 8;
    set(t, x, y, west ? (y % 6 === 0 ? "snow0" : "white") : y % 6 === 3 ? "grey1" : "snow1");
    if (x === 0 || x === 15) set(t, x, y, "asphalt1"); // eaves
    if (x === 7 || x === 8) set(t, x, y, "white");
  });
  return t;
};
export const snowGableEw = (): Tile => transpose(snowGableNs());

/** A flat roof under an even layer of snow, with a vent poking through. */
export const snowFlat = (): Tile => {
  const t = snow();
  for (const [x, y] of [
    [10, 4],
    [11, 4],
  ] as const)
    set(t, x, y, "asphalt0");
  set(t, 10, 5, "snow1");
  set(t, 11, 5, "snow1");
  return t;
};
