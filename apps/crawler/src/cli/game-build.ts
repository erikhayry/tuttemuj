/**
 * Build the game data (docs/gamification.md) offline into data/game/:
 * quiz.json (QuizQuestion[]) and photo-spots.json (PhotoSpot[]), from data/pages,
 * data/entities/places.json, data/frontier.jsonl and data/images.jsonl.
 * Deterministic: stable ids and sorted output. Fails if an item does not decode (e.g. no sourceUrl)
 * or points to a place without a location.
 */
import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  FrontierEntry,
  GAME_DATA_VERSION,
  ImageClassification,
  PageExtraction,
  PhotoSpot,
  PlaceEntity,
  QuizQuestion,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { photoSpots } from "../game/photo-spots.ts";
import { dedupeQuestions } from "../game/quiz-common.ts";
import { whatQuestions } from "../game/quiz-what.ts";
import { whenQuestions } from "../game/quiz-when.ts";
import { whoQuestions } from "../game/quiz-who.ts";
import { placeLookup } from "../game/shared.ts";
import { readJsonl } from "../jsonl.ts";

const config = loadConfig();
const dataDir = config.DATA_DIR;

const pagesDir = join(dataDir, "pages");
const pages: PageExtraction[] = [];
for (const file of (await readdir(pagesDir, { recursive: true })).filter((f) =>
  f.endsWith(".json"),
))
  pages.push(
    Schema.decodeUnknownSync(PageExtraction)(
      JSON.parse(await readFile(join(pagesDir, file), "utf8")),
    ),
  );
const places = Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
  JSON.parse(await readFile(join(dataDir, "entities", "places.json"), "utf8")),
);
const frontier = await readJsonl(join(dataDir, "frontier.jsonl"), FrontierEntry);
const classes = await readJsonl(join(dataDir, "images.jsonl"), ImageClassification);

const lookup = placeLookup(places);
const quiz = dedupeQuestions([
  ...whenQuestions(pages, lookup),
  ...whoQuestions(pages, lookup),
  ...whatQuestions(pages, lookup),
]);

// Real camera points come from /images-describe (#100). Until its file and schema exist, every spot
// uses the fallback precision "place".
const scenes = join(dataDir, "derived", "image-scenes.jsonl");
const hasScenes = await access(scenes).then(
  () => true,
  () => false,
);
if (hasScenes) console.warn(`${scenes} exists but is not read yet: using place points.`);
const { spots, stats } = photoSpots(pages, lookup, frontier, classes);

// Every item must sit at a located place: the app checks "am I there?" against that point.
for (const item of [...quiz, ...spots])
  if (!lookup.located.has(item.placeId)) throw new Error(`No location for place ${item.placeId}`);

const out = join(dataDir, "game");
await mkdir(out, { recursive: true });
// Decoding on the way out is the I/O check: a missing sourceUrl or a bad option count fails here.
const write = (name: string, value: unknown) =>
  writeFile(join(out, name), `${JSON.stringify(value, null, 2)}\n`);
await write("quiz.json", Schema.decodeUnknownSync(Schema.Array(QuizQuestion))(quiz));
await write("photo-spots.json", Schema.decodeUnknownSync(Schema.Array(PhotoSpot))(spots));

const count = (kind: string) => quiz.filter((q) => q.kind === kind).length;
console.log(
  [
    `game data v${GAME_DATA_VERSION}`,
    `quiz: ${quiz.length} questions at ${new Set(quiz.map((q) => q.placeId)).size} places ` +
      `(när ${count("when")}, vem ${count("who")}, vad ${count("what-was-here")})`,
    `photo spots: ${spots.length} at ${new Set(spots.map((s) => s.placeId)).size} places, ` +
      `${spots.filter((s) => s.year !== undefined).length} with a year ` +
      `(image facts ${stats.facts}, one located place ${stats.onePlace}, ` +
      `image found ${stats.imageFound}, showable ${stats.showable})`,
  ].join("\n"),
);
