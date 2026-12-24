/**
 * Build every model spec in data/world/models/*.json into apps/world/public/models/<slug>.vox,
 * plus index.json with where each model sits on the map. Offline: no requests.
 *
 *   pnpm --filter @tuttemuj/voxel voxelize [--preview <dir>]
 *
 * --preview also writes <dir>/<slug>.png (isometric + top-down). Previews are not committed.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type VoxelModelIndexEntry, VoxelModelSpec } from "@tuttemuj/schema";
import { Schema } from "effect";
import { build, preview, toVox } from "../src/index.ts";

const root = resolve(import.meta.dirname, "../../..");
const specDir = join(root, "data/world/models");
const outDir = join(root, "apps/world/public/models");
const flag = process.argv.indexOf("--preview");
const previewDir = flag >= 0 ? process.argv[flag + 1] : undefined;

await mkdir(outDir, { recursive: true });
if (previewDir) await mkdir(previewDir, { recursive: true });

const index: Array<VoxelModelIndexEntry> = [];
for (const file of (await readdir(specDir)).filter((f) => f.endsWith(".json")).sort()) {
  // Validate at the I/O boundary: a bad spec fails here with a readable schema error.
  const spec = Schema.decodeUnknownSync(VoxelModelSpec)(
    JSON.parse(await readFile(join(specDir, file), "utf8")),
  );
  const { grid, frame, originCell } = build(spec);
  const vox = toVox(grid);
  await writeFile(join(outDir, `${spec.slug}.vox`), vox);
  if (previewDir) await writeFile(join(previewDir, `${spec.slug}.png`), preview(grid));
  index.push({
    slug: spec.slug,
    name: spec.name,
    file: `${spec.slug}.vox`,
    // Spreading `{}` adds nothing, so these keys only appear for models that have them.
    ...(spec.footprint.osmWay === undefined ? {} : { osmWay: spec.footprint.osmWay }),
    ...(spec.historic ? { historic: true } : {}),
    ...(spec.years ? { years: spec.years } : {}),
    voxelSize: spec.voxelSize,
    size: [grid.w, grid.d, grid.h],
    origin: frame.origin,
    originCell,
    // Radians, counter-clockwise from east. The model was turned by -angle; turn it by +angle around originCell to place it.
    angle: Number(frame.angle.toFixed(4)),
  });
  console.log(
    `${spec.slug}: ${grid.w}×${grid.d}×${grid.h} voxels, ${(vox.length / 1024).toFixed(0)} KB`,
  );
}
await writeFile(join(outDir, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
