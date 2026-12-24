// Preview PNG: an isometric view (left) and a straight top-down view like GTA 1's camera (right).
// Painter's algorithm: voxels are drawn back to front (by x + y + z), each as its visible faces.
import type { Grid } from "./grid.ts";
import { Image } from "./png.ts";

type Rgb = readonly [number, number, number];

const rgb = (hex: string, shade: number): Rgb => [
  Math.min(255, Math.round(Number.parseInt(hex.slice(1, 3), 16) * shade)),
  Math.min(255, Math.round(Number.parseInt(hex.slice(3, 5), 16) * shade)),
  Math.min(255, Math.round(Number.parseInt(hex.slice(5, 7), 16) * shade)),
];

export const preview = (g: Grid, scale = 4): Buffer => {
  const s = scale;
  const project = (x: number, y: number, z: number): [number, number] => [
    (x - y) * s + g.d * s + s,
    ((x + y) * s) / 2 - z * s + g.h * s + s,
  ];
  const isoW = (g.w + g.d) * s + 2 * s;
  const isoH = ((g.w + g.d) * s) / 2 + g.h * s + 2 * s;
  const top = 3;
  const img = new Image(
    Math.ceil(isoW + g.w * top + 3 * s),
    Math.ceil(Math.max(isoH, g.d * top + 2 * s)),
    [214, 222, 206],
  );
  const hex = (i: number) => g.colors[i - 1] ?? "#ff00ff";

  for (let sum = 0; sum < g.w + g.d + g.h; sum++)
    for (let z = 0; z < g.h; z++)
      for (let x = 0; x < g.w; x++) {
        const y = sum - x - z;
        if (y < 0 || y >= g.d) continue;
        const v = g.get(x, y, z);
        if (v === 0) continue;
        const c = hex(v);
        if (g.get(x, y, z + 1) === 0)
          img.fill(
            [
              project(x, y, z + 1),
              project(x + 1, y, z + 1),
              project(x + 1, y + 1, z + 1),
              project(x, y + 1, z + 1),
            ],
            rgb(c, 1.05),
          );
        if (g.get(x + 1, y, z) === 0)
          img.fill(
            [
              project(x + 1, y, z),
              project(x + 1, y + 1, z),
              project(x + 1, y + 1, z + 1),
              project(x + 1, y, z + 1),
            ],
            rgb(c, 0.8),
          );
        if (g.get(x, y + 1, z) === 0)
          img.fill(
            [
              project(x, y + 1, z),
              project(x + 1, y + 1, z),
              project(x + 1, y + 1, z + 1),
              project(x, y + 1, z + 1),
            ],
            rgb(c, 0.62),
          );
      }

  // Top-down: the highest voxel in each column, darker the lower it is.
  const ox = Math.ceil(isoW + s);
  for (let y = 0; y < g.d; y++)
    for (let x = 0; x < g.w; x++)
      for (let z = g.h - 1; z >= 0; z--) {
        const v = g.get(x, y, z);
        if (v === 0) continue;
        const color = rgb(hex(v), 0.55 + (0.5 * z) / g.h);
        for (let py = 0; py < top; py++)
          for (let px = 0; px < top; px++)
            img.put(ox + x * top + px, s + (g.d - 1 - y) * top + py, color);
        break;
      }
  return img.toPng();
};
