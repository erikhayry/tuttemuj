/**
 * Check the curated quests in data/game/quests.json (docs/gamification.md, #110) and print each route.
 * quests.json is written by hand (and reviewed), not built: this only validates it.
 * Fails when a quest does not decode, a step's place has no location, a step's page is not one of
 * the place's pages, a question id is not the stable hash, or the challenge does not point to it.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PlaceEntity, Quest } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { stableId } from "../game/shared.ts";

const dataDir = loadConfig().DATA_DIR;
const readJson = async (...path: string[]) =>
  JSON.parse(await readFile(join(dataDir, ...path), "utf8")) as unknown;

const quests = Schema.decodeUnknownSync(Schema.Array(Quest))(await readJson("game", "quests.json"));
const places = new Map(
  Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
    await readJson("entities", "places.json"),
  ).map((p) => [p.id, p]),
);

/** Metres between two points (equirectangular: fine at town scale). */
const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const lat = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  return Math.hypot((a.lng - b.lng) * 111_320 * Math.cos(lat), (a.lat - b.lat) * 110_540);
};

const errors: string[] = [];
for (const quest of quests) {
  const fail = (step: number, message: string) =>
    errors.push(`${quest.id} step ${step + 1}: ${message}`);
  let total = 0;
  const lines: string[] = [];
  quest.steps.forEach((step, i) => {
    const place = places.get(step.placeId);
    if (!place?.location) {
      fail(i, `no location for ${step.placeId}`);
      return;
    }
    const { question, challenge } = step;
    const urls = new Set([
      step.sourceUrl,
      question.sourceUrl,
      challenge.sourceUrl,
      ...step.sourceUrls,
    ]);
    for (const url of urls)
      if (!place.pages.includes(url)) fail(i, `${url} is not a page of ${step.placeId}`);
    if (step.sourceUrls[0] !== step.sourceUrl) fail(i, "sourceUrls must start with sourceUrl");
    if (question.placeId !== step.placeId || challenge.placeId !== step.placeId)
      fail(i, "question and challenge must be at the step's place");
    const id = stableId(question.kind, question.placeId, question.sourceUrl, question.answer);
    if (question.id !== id) fail(i, `question id should be ${id}`);
    if (challenge.ref !== question.id) fail(i, "challenge.ref must be the question id");
    if (question.options.includes(question.answer)) fail(i, "an option repeats the answer");
    const prev = i > 0 ? places.get(quest.steps[i - 1]?.placeId ?? "")?.location : undefined;
    const leg = prev ? metres(prev, place.location) : 0;
    total += leg;
    lines.push(`  ${i + 1}. ${step.placeId} (+${Math.round(leg)} m)`);
  });
  console.log(`${quest.id}: ${quest.steps.length} steps, ${(total / 1000).toFixed(2)} km`);
  console.log(lines.join("\n"));
}
if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
