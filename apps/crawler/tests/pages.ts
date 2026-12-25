import type { PageExtraction } from "@tuttemuj/schema";
import { pageId } from "../src/extract/paths.ts";
import { url } from "./cli.ts";

type Place = { name: string; kind?: string; alt?: string[]; address?: string; geo?: unknown };

/**
 * A saved page file (`data/pages/<id>.json`) as `extract:save` writes it, with only what a test
 * needs filled in. Returns the path under the fixture folder and the JSON to write there.
 */
export function pageFile(
  path: string,
  fields: { title?: string; places?: Place[]; events?: unknown[] } = {},
): [string, PageExtraction] {
  const sourceUrl = url(path);
  const page = {
    sourceUrl,
    title: fields.title ?? path,
    summary: "",
    topics: [],
    people: [],
    events: fields.events ?? [],
    places: (fields.places ?? []).map(({ alt, kind, ...p }) => ({
      ...p,
      kind: kind ?? "building",
      alternateNames: alt ?? [],
    })),
    contentHash: "h",
    extractionVersion: 1,
    model: "m",
    extractedAt: "2026-11-15T00:00:00.000Z",
  } as unknown as PageExtraction;
  return [`data/pages/${pageId(sourceUrl)}.json`, page];
}
