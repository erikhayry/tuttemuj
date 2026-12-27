// Images to describe again (#340): data/sources/image-redescribe.json, read by `images:describe-next`.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageRedescribeFile, type ImageScene, pendingRedescribes } from "@tuttemuj/schema";
import { Schema } from "effect";

/** The listed images still waiting for a new row, each with our note on what the old row got wrong. */
export async function readRedescribes(
  dataDir: string,
  scenes: readonly ImageScene[],
): Promise<ReadonlyMap<string, string>> {
  const list = Schema.decodeUnknownSync(ImageRedescribeFile)(
    JSON.parse(await readFile(join(dataDir, "sources", "image-redescribe.json"), "utf8")),
  );
  const pending = pendingRedescribes(list, scenes);
  return new Map(list.filter((r) => pending.has(r.url)).map((r) => [r.url, r.reason]));
}
