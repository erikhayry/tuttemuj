/**
 * Build the game data (docs/gamification.md) offline into data/game/:
 * cards.json (PlaceCard[]), quiz.json (QuizQuestion[]) and photo-spots.json (PhotoSpot[]), from
 * data/pages, data/entities/places.json, data/frontier.jsonl, data/images.jsonl,
 * data/derived/image-scenes.jsonl (camera points, #100), data/sources/use-synonyms.json and
 * data/derived/event-conflicts.json (disputed events are never asked, #181).
 * Deterministic: stable ids and sorted output. Fails if an item does not decode (e.g. no sourceUrl)
 * or points to a place without a location.
 */
import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  EventConflicts,
  FrontierEntry,
  GAME_DATA_VERSION,
  ImageClassification,
  ImageScene,
  PageExtraction,
  PhotoSpot,
  PlaceCard,
  PlaceEntity,
  QuizQuestion,
  UseSynonymGroup,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { placeCards } from "../game/cards.ts";
import { disputedEvents, type IsDisputed } from "../game/disputed.ts";
import { photoSpots } from "../game/photo-spots.ts";
import { withCameraPoints } from "../game/photo-spots-camera.ts";
import { dedupeQuestions } from "../game/quiz-common.ts";
import { nameOriginQuestions } from "../game/quiz-name-origin.ts";
import { synonymCanon, whatQuestions } from "../game/quiz-what.ts";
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
const synonyms = Schema.decodeUnknownSync(Schema.Array(UseSynonymGroup))(
  JSON.parse(await readFile(join(dataDir, "sources", "use-synonyms.json"), "utf8")),
);
const scenesFile = join(dataDir, "derived", "image-scenes.jsonl");
const scenes = await access(scenesFile).then(
  () => readJsonl(scenesFile, ImageScene),
  () => [],
);

const lookup = placeLookup(places);
const { conflicts } = Schema.decodeUnknownSync(EventConflicts)(
  JSON.parse(await readFile(join(dataDir, "derived", "event-conflicts.json"), "utf8")),
);
const questions = (isDisputed: IsDisputed) =>
  dedupeQuestions([
    ...whenQuestions(pages, lookup, isDisputed),
    ...whoQuestions(pages, lookup, isDisputed),
    ...whatQuestions(pages, lookup, synonyms),
    ...nameOriginQuestions(pages, lookup),
  ]);
const quiz = questions(disputedEvents(conflicts));
// Built once more without the filter, only to report how many questions the conflicts removed.
const disputedCount = questions(() => false).length - quiz.length;

// Fallback spots at the place's point first, then real camera points where /images-describe has one.
const fallback = photoSpots(pages, lookup, frontier, classes);
const { spots, stats: camera } = withCameraPoints(fallback.spots, scenes, lookup, classes);
const stats = fallback.stats;
const cards = placeCards(pages, lookup, quiz, spots, classes, synonymCanon(synonyms));

// Every item must sit at a located place: the app checks "am I there?" against that point.
for (const item of [...quiz, ...spots, ...cards])
  if (!lookup.located.has(item.placeId)) throw new Error(`No location for place ${item.placeId}`);

const out = join(dataDir, "game");
await mkdir(out, { recursive: true });
// Decoding on the way out is the I/O check: a missing sourceUrl or a bad option count fails here.
const write = (name: string, value: unknown) =>
  writeFile(join(out, name), `${JSON.stringify(value, null, 2)}\n`);
await write("cards.json", Schema.decodeUnknownSync(Schema.Array(PlaceCard))(cards));
await write("quiz.json", Schema.decodeUnknownSync(Schema.Array(QuizQuestion))(quiz));
await write("photo-spots.json", Schema.decodeUnknownSync(Schema.Array(PhotoSpot))(spots));

const count = (kind: string) => quiz.filter((q) => q.kind === kind).length;
console.log(
  [
    `game data v${GAME_DATA_VERSION}`,
    `quiz: ${quiz.length} questions at ${new Set(quiz.map((q) => q.placeId)).size} places ` +
      `(när ${count("when")}, vem ${count("who")}, vad ${count("what-was-here")}, ` +
      `namn ${count("name-origin")})`,
    `disputed: ${disputedCount} questions dropped (${conflicts.length} event conflicts)`,
    `difficulty: ${[1, 2, 3].map((d) => `${d}: ${quiz.filter((q) => q.difficulty === d).length}`).join(", ")}`,
    `cards: ${cards.length}, ${cards.filter((c) => c.image).length} with an image`,
    `photo spots: ${spots.length} at ${new Set(spots.map((s) => s.placeId)).size} places, ` +
      `${spots.filter((s) => s.year !== undefined).length} with a year ` +
      `(image facts ${stats.facts}, one located place ${stats.onePlace}, ` +
      `image found ${stats.imageFound}, showable ${stats.showable}); ` +
      `camera points: ${camera.upgraded} upgraded, ${camera.added} added`,
  ].join("\n"),
);
