// Write a grid as a MagicaVoxel .vox file (version 150): MAIN { SIZE, XYZI, RGBA }.
// Format: https://github.com/ephtracy/voxel-model/blob/master/MagicaVoxel-file-format-vox.txt
// All ints are 4-byte little-endian. Only visible voxels are written, which keeps files small.
import type { Grid } from "./grid.ts";

const chunk = (id: string, content: Buffer, children: Buffer = Buffer.alloc(0)): Buffer => {
  const head = Buffer.alloc(12);
  head.write(id, 0, "ascii");
  head.writeInt32LE(content.length, 4);
  head.writeInt32LE(children.length, 8);
  return Buffer.concat([head, content, children]);
};

export const toVox = (g: Grid): Buffer => {
  const size = Buffer.alloc(12);
  size.writeInt32LE(g.w, 0);
  size.writeInt32LE(g.d, 4);
  size.writeInt32LE(g.h, 8);

  const voxels: Array<number> = [];
  for (let z = 0; z < g.h; z++)
    for (let y = 0; y < g.d; y++)
      for (let x = 0; x < g.w; x++) if (g.visible(x, y, z)) voxels.push(x, y, z, g.get(x, y, z));
  const xyzi = Buffer.alloc(4 + voxels.length);
  xyzi.writeInt32LE(voxels.length / 4, 0);
  Buffer.from(voxels).copy(xyzi, 4);

  // Palette slot i holds colour index i + 1; unused slots stay transparent black.
  const rgba = Buffer.alloc(256 * 4);
  g.colors.forEach((hex, i) => {
    rgba.writeUInt8(Number.parseInt(hex.slice(1, 3), 16), i * 4);
    rgba.writeUInt8(Number.parseInt(hex.slice(3, 5), 16), i * 4 + 1);
    rgba.writeUInt8(Number.parseInt(hex.slice(5, 7), 16), i * 4 + 2);
    rgba.writeUInt8(255, i * 4 + 3);
  });

  const children = Buffer.concat([chunk("SIZE", size), chunk("XYZI", xyzi), chunk("RGBA", rgba)]);
  const header = Buffer.alloc(8);
  header.write("VOX ", 0, "ascii");
  header.writeInt32LE(150, 4);
  return Buffer.concat([header, chunk("MAIN", Buffer.alloc(0), children)]);
};
