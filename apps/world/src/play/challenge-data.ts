import { PhotoSpot, QuizQuestion } from "@tuttemuj/schema";
import { Schema } from "effect";

/** Questions in one place's deck. */
const DECK = 5;
/** docs/gamification.md: at most 40 % of a place's questions are "när". */
const MAX_WHEN = 0.4;

/**
 * At most DECK questions for a place, easiest first up to `cap` (the ramp), and never more than
 * 40 % "när". If the place has too few other questions, "när" ones are dropped until it holds,
 * so a place with only "när" questions has no quiz.
 */
export const deckFor = (questions: ReadonlyArray<QuizQuestion>, cap: 1 | 2 | 3) => {
  const sorted = [...questions].sort(
    (a, b) =>
      Number(a.difficulty > cap) - Number(b.difficulty > cap) ||
      a.difficulty - b.difficulty ||
      a.id.localeCompare(b.id),
  );
  const target = Math.min(DECK, sorted.length);
  const deck: QuizQuestion[] = [];
  let whens = 0;
  for (const q of sorted) {
    if (deck.length === target) break;
    if (q.kind === "when" && whens + 1 > Math.floor(target * MAX_WHEN)) continue;
    if (q.kind === "when") whens++;
    deck.push(q);
  }
  // Fewer non-"när" questions than hoped: trim "när" from the end until it is ≤ 40 % again.
  while (whens > Math.floor(deck.length * MAX_WHEN)) {
    const last = deck.findLastIndex((q) => q.kind === "when");
    deck.splice(last, 1);
    whens--;
  }
  return deck;
};

/** The ramp: easy questions for the first 25 places, medium up to 75, then all. */
export const capFor = (collected: number): 1 | 2 | 3 =>
  collected < 25 ? 1 : collected < 75 ? 2 : 3;

/**
 * Quiz questions and real camera points, loaded on first use like the cards. Only `camera`
 * spots make a "Stå där fotografen stod" challenge: a `place` spot is just the place's own point,
 * where the walker already stands.
 */
export const loadChallenges = async () => {
  const [quizJson, spotsJson] = await Promise.all([
    import("../../../../data/game/quiz.json"),
    import("../../../../data/game/photo-spots.json"),
  ]);
  const quiz = Schema.decodeUnknownSync(Schema.Array(QuizQuestion))(quizJson.default);
  const spots = Schema.decodeUnknownSync(Schema.Array(PhotoSpot))(spotsJson.default);
  const quizAt = Map.groupBy(quiz, (q) => q.placeId);
  const cameraAt = Map.groupBy(
    spots.filter((s) => s.precision === "camera"),
    (s) => s.placeId,
  );
  return {
    deck: (placeId: string, collected: number) =>
      deckFor(quizAt.get(placeId) ?? [], capFor(collected)),
    photoSpot: (placeId: string) => cameraAt.get(placeId)?.[0],
  };
};
export type Challenges = Awaited<ReturnType<typeof loadChallenges>>;
