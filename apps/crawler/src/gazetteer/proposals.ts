// data/sources/coord-proposals.json: coordinates `/coords-propose` suggests, one entry per place.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CoordsProposal } from "@tuttemuj/schema";
import { Schema } from "effect";
import { normalizeName } from "./build.ts";

const decode = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(CoordsProposal)));

export const proposalsPath = (dataDir: string) => join(dataDir, "sources", "coord-proposals.json");

export async function readProposals(dataDir: string): Promise<CoordsProposal[]> {
  try {
    return [...decode(await readFile(proposalsPath(dataDir), "utf8"))];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

/** By normalized name. */
export const proposalsByName = (proposals: readonly CoordsProposal[]) =>
  new Map(proposals.map((p) => [normalizeName(p.name), p]));

/** Sorted by name, so each batch only adds lines. A newer proposal for a name replaces the old. */
export async function writeProposals(dataDir: string, proposals: readonly CoordsProposal[]) {
  const sorted = [...proposalsByName(proposals).values()].sort((a, b) =>
    a.name.localeCompare(b.name, "sv"),
  );
  await writeFile(proposalsPath(dataDir), `${JSON.stringify(sorted, null, 2)}\n`, "utf8");
}
