// Decides what gamification must skip: the word rules plus the hand list in data/sources.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  type PageExtraction,
  type SensitiveCategory,
  type SensitiveEntry,
  SensitiveEventsFile,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { SENSITIVE_RULES } from "./sensitive-rules.ts";

// "No lives were lost" must not count as a death.
const NEGATED = /(inga|ingen) (människoliv|dödsoffer|omkom)/g;

/** The first category whose rules match the text, if any. */
export function categoryOf(text: string): SensitiveCategory | undefined {
  const lower = text.toLowerCase().replace(NEGATED, "");
  const categories = Object.keys(SENSITIVE_RULES) as SensitiveCategory[];
  return categories.find((c) => SENSITIVE_RULES[c].some((rule) => rule.test(lower)));
}

type EventText = { title: string; description?: string | undefined };

export function sensitiveFilter(list: SensitiveEventsFile) {
  const key = (e: Pick<SensitiveEntry, "sourceUrl" | "title">) =>
    `${e.sourceUrl}\n${e.title ?? ""}`;
  const include = new Set(list.include.map(key));
  const exclude = new Set(list.exclude.map(key));

  const event = (sourceUrl: string, { title, description }: EventText): boolean => {
    const id = key({ sourceUrl, title });
    if (exclude.has(id)) return false;
    return (
      include.has(id) ||
      include.has(key({ sourceUrl })) ||
      categoryOf(`${title}. ${description ?? ""}`) !== undefined
    );
  };

  /** A text of our own about a page (a pitch, a name origin). */
  const text = (sourceUrl: string, value: string): boolean =>
    !exclude.has(key({ sourceUrl })) &&
    (include.has(key({ sourceUrl })) || categoryOf(value) !== undefined);

  /** The page as a whole is about something sensitive: its title or story pitch says so. */
  const page = (p: PageExtraction): boolean =>
    text(p.sourceUrl, `${p.title ?? ""}. ${p.comicCandidate?.pitch ?? ""}`);

  return { event, text, page };
}
export type SensitiveFilter = ReturnType<typeof sensitiveFilter>;

/** Read and check the hand list. A missing or bad file is an error: we never skip the list. */
export const loadSensitiveFilter = async (dataDir: string): Promise<SensitiveFilter> =>
  sensitiveFilter(
    Schema.decodeUnknownSync(SensitiveEventsFile)(
      JSON.parse(await readFile(join(dataDir, "sources", "sensitive-events.json"), "utf8")),
    ),
  );
