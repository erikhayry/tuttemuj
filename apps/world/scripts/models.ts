/** Read public/models/index.json and place each voxel model in grid metres (#130). */
import { readFileSync } from "node:fs";
import { VoxelModelIndexEntry, type WorldModel } from "@tuttemuj/schema";
import { Schema } from "effect";
import type { projector } from "./project.ts";

const index = Schema.decodeUnknownSync(Schema.Array(VoxelModelIndexEntry))(
  JSON.parse(readFileSync(new URL("../public/models/index.json", import.meta.url), "utf8")),
);

/** OSM way ids that a model replaces. */
export const modelWays = new Set(index.flatMap((m) => (m.osmWay === undefined ? [] : [m.osmWay])));

/** `buildingOf` maps an OSM way id to its building number in the grid. */
export const worldModels = (
  proj: ReturnType<typeof projector>,
  buildingOf: Map<number, number>,
): WorldModel[] =>
  index.map((m) => {
    const [x, y] = proj.toXY(m.origin.lat, m.origin.lng);
    const n = m.osmWay === undefined ? undefined : buildingOf.get(m.osmWay);
    return {
      slug: m.slug,
      file: m.file,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      angle: m.angle,
      voxelSize: m.voxelSize,
      originCell: m.originCell,
      buildings: n === undefined ? [] : [n],
      // Only models that have them get these keys (spreading `{}` adds nothing).
      ...(m.osmWay === undefined ? {} : { osmWay: m.osmWay }),
      ...(m.historic ? { historic: true } : {}),
      ...(m.years ? { years: m.years } : {}),
    };
  });
