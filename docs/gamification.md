# Gamification plan

Plan only (issue #101, epic #97). No UI yet. The game data is built by #104.

## Rules the game keeps

- **No AI at request time.** Every question, quest and spot is built offline into `data/game/*.json` and only read by the app, like the v1 buttons (`docs/v1-plan.md`).
- **Send people to the site.** Every card, question and step has a `sourceUrl`. The reward for an answer is the link to the page, never a quote. Text in game files is our own short Swedish, never page text.
- **Images are loaded from nykarlebyvyer.nu** and link to their page. Never rehosted.
- **No accounts in v1.** Progress lives in the browser (local storage). The user's location never leaves the device: "am I at the place?" is checked on the phone against the points in the game files.

## Data we have (2026-12-24)

Counted from `data/pages/**` and `data/entities/*` with a scratch script.

| What                                         | Count                                 |
| -------------------------------------------- | ------------------------------------- |
| Page files (all have `pageType`)             | 8,407                                 |
| Places / located places                      | 5,899 / **410**                       |
| Located places with ≥ 3 / ≥ 10 pages         | 288 / 212                             |
| Events with a year / and at a located place  | 14,625 / **7,430**                    |
| Events with day + month at a located place   | 2,623                                 |
| Person–place relations / at a located place  | 16,035 / **6,894** (3,127 with years) |
| Image facts / showing a located place        | 7,860 / **4,653**                     |
| Image facts with a year and a located place  | **2,330** (323 distinct places)       |
| Image facts with exactly one located place   | 3,635                                 |
| Place uses at a located place                | 4,931                                 |
| Name origins at a located place              | 272                                   |
| Story pages / with a located place           | 1,133 / 837                           |
| Images with Jev scores (`data/images.jsonl`) | 15,348 (12,086 with `photo > 0.5`)    |
| Images with a camera point                   | **0** (`/images-describe`, #100)      |

Distinct located places with: dated events 389, relations 345, images 378. So almost every located place can host something. Story themes at located places: 1808–09 war 106 pages, fires 203 pages, Topelius named on 846 pages.

Image facts point to an image by its `[bild n]` marker number. The image URL is `images[n-1]` of the page's entry in `data/frontier.jsonl` (to be confirmed in #104).

## Data (built by `game:build`, #104)

`pnpm --filter @tuttemuj/crawler game:build` (also the last step of `pnpm data:rebuild`) writes `data/game/cards.json`, `data/game/quiz.json` and `data/game/photo-spots.json`. Offline, deterministic (same input, same bytes). Schemas in `packages/schema/src/game.ts` (`GAME_DATA_VERSION = 3`). Counts on 2026-12-24 (#139):

| File               | Items  | Places | Notes                                                                          |
| ------------------ | ------ | ------ | ------------------------------------------------------------------------------ |
| `cards.json`       | 409    | 409    | one per located place; 225 with an image                                       |
| `quiz.json`        | 11,202 | 348    | när 7,134 · vem 2,043 · vad 1,863 · namn 162; 234 places have ≥ 3              |
| `photo-spots.json` | 2,096  | 225    | 7 `precision: "camera"` (1 upgraded, 6 added), rest `place`; 1,139 with a year |

Rules:

- **Place names** in prompts are the page's own name for the place ("Juthbacka"), so each question reads like its source page. The whole town (`nykarleby`) gets no items: its point is only the centre.
- **När:** exact-year events only (no "ca", no span, no number in the title). A title with two years at one place is dropped. Wrong years 10–60 years off, ≥ 5 apart, never in the future.
- **Vem:** relations with years. "Vem ägde/byggde/drev X?" only for kinds that can be owned/built/run (a relation "built" at a lake is something built there); otherwise "X: vem bodde här …?". Wrong options: same relation at other places, same era (±60 years) first, never anyone tied to this place, one per surname, full names for full names. Several right answers in the town (many teachers at Seminariet) are fine: only one option is tied to the place.
- **Vad:** place uses, with years when stated. Wrong options: uses seen at ≥ 3 places that this place never had, none inside another ("affär"/"klädaffär"). Dropped when the place name holds the answer ("Döbelnmonumentet: monument").
- **Namn (`name-origin`):** "Varför heter X så?" from `PlaceMention.nameOrigin` (already our own sentence). One per place and page name, first page by URL. Wrong options: other places' origins, same place kind first, one per place, never one that shares a word stem with X's name or names its own place. An answer that repeats X's stem ("Topeliusparken … Topelius namn") is kept but marked easy.
- **Vad synonyms:** `data/sources/use-synonyms.json` (`UseSynonymGroup[]`) groups near-synonyms ("skola"/"folkskola"/"seminarium" …, all shops under "butik"). Uses are compared by group, so no wrong option is in the answer's group or in any group the place ever had; wrong options are shown as the group word. Cards count and show uses by group too.
- **Cards:** `PlaceCard` per located place: name, kind, point, counts (pages, events, people, uses, photos, questions), first/last event year, a line (v3, #188): the place's description from our extractions (main page first; none that lean on the page's photo or letter writer), else uses with years ("Bank från 1917, elaffär 1977–2016."), else a comic pitch naming it, else the template ("Byggnad på 48 sidor, bl.a. …"); `lineSource` says which and `lineUrl` links the description or pitch page (2026-12-24: description 329, uses 9, pitch 1, counts 71), the photo spot with the best Jev score (`photo × buildingVisible`) and every page as `sourceUrls`.
- **Difficulty:** every question has `difficulty` 1–3. När: nearest wrong year ≥ 30 years off → 1, ≥ 15 → 2, else 3 (1,231 / 3,715 / 2,188). Vad 1, vem 2, namn 2 (1 when the answer repeats the name). Data keeps every question; **the app picks at most 40 % "när" per place** (orchestrator default) and can use `difficulty` to ramp up.
- **Camera points:** `data/derived/image-scenes.jsonl` (#100) rows with a `camera` replace a spot's point with the camera point and add its `bearing` (`precision: "camera"`). A described image with no spot gets one at the first located place the scene names (page-tied first), if Jev calls it showable.
- **Photo spots:** image facts that name exactly one place, which is located; the image is `images[n-1]` of the page's frontier entry (confirmed against `markImages` and by hand on `willmansper.html`: `[bild 6]` = `pw05.jpg`), used only when the frontier `contentHash` equals the page file's; only `isShowableImage`. One spot per image (first page by URL).
- **Spot check:** 10 random questions (4 när, 3 vem, 3 vad) checked against their page files: all 10 match the page's event, relation or use.

**Play mode round 2 (#188, apps/world):** a compass points to the nearest uncollected place (or the photo hunt's ring). After a card, "Fråga" asks the place's next unanswered question from a deck of ≤ 5: easiest first up to a ramp cap (difficulty 1 for the first 25 places, ≤ 2 up to 75, then all), at most 40 % "när" (a place with only "när" questions has no quiz). "Stå där fotografen stod" exists only for `camera` spots (7 now): the photo shows and a yellow ring marks the camera point. Answers are kept in localStorage; the counter shows correct answers.

Not built yet: `quests.json`, `badges.json`.

## Game modes

Ranked by value for effort. "Have it?" uses the numbers above.

### 1. Samla platser (collection book) — effort S

- **Play:** a book of cards, one per located place. Walk within ~40 m and the card unlocks: name, kind, our short line, years, and its links to the site (pages, photos). A locked card shows only a silhouette and the distance.
- **Data:** located places (410), their pages, one showable image each, page count for rarity (common/rare by number of pages).
- **Have it?** Yes. Pure projection of `data/entities/places.json` + image facts.
- **Why first:** the base for every other mode (visited set, badges, streaks).

### 2. Vem/vad/när-quiz at a place — effort M

- **Play:** at an unlocked place, 3 questions: "När brann …?", "Vem ägde … 1890?", "Vad fanns här förr?". Multiple choice, 3–4 options. After the answer: "Läs mer" links to the page.
- **Data:** dated events at located places (7,430), relations with years (3,127), place uses (4,931). Wrong options from the same data: other years ±10–60, other people with the same relation, other uses in town.
- **Have it?** Yes, enough for several questions per place. Must drop questions whose answer is ambiguous (two events, same title).
- **Risk:** generated wording. Template-only (fixed Swedish patterns per question kind), so no page text and no AI.

### 3. Gissa året — effort S

- **Play:** an old photo of the place you stand at (or anywhere, at home). Slide to a year; points by how close. Then the link to the photo's page.
- **Data:** image facts with a year at a located place: 2,330 over 323 places. Filter with Jev `photo > 0.5`.
- **Have it?** Yes.

### 4. Stå där fotografen stod — effort L

- **Play:** the app shows an old photo and an arrow. Walk to the camera point, face the bearing, compare then and now. Optional: take your own photo (stays on the phone).
- **Data:** a camera point + bearing per image (`PhotoSpot`). Until #100 gives real camera points, a fallback spot is the point of the single located place the image shows (3,635 candidates), marked `precision: "place"`: "the photo shows this place", not "stand here".
- **Have it?** Fallback yes; real camera points no (0 today). The best mode, but it waits on image analysis.

### 5. Tidsresa (quests) — effort M

- **Play:** a walk of 4–6 places through one story: "1808", "Stadsbränderna", "Topelius Nykarleby". Each step: go there, read our one-line hint, answer one question or find a photo spot, open the page. Finish = badge.
- **Data:** a theme tag per event/page and an ordered route of located places. Themes can be found offline by keyword and year (1808: 106 pages, fires: 203); the route order and our step text are curated by hand (or by Claude offline) and reviewed.
- **Have it?** Raw facts yes; curated quests no. Start with 3 hand-reviewed quests.

### 6. Retro-karta (GTA-1 style) — effort XL, later

- **Play:** a top-down pixel map of town (3D epic, #102/#105). Located stories are pickups; walking in the real town moves your avatar; unlocked cards light up buildings. Can also be played at home as "explore mode".
- **Data:** all of the above plus the 3D world. No new game data; it reads the same files.
- **Have it?** No world yet. Plan the files so this mode needs nothing new.

### Also judged

- **Hände på dagens datum-utmaning:** visit a place where something happened on today's date (2,623 events with day + month). Cheap daily goal; fold into streaks (mode 1) rather than a mode of its own.
- **Namnjakt:** guess why a street has its name (272 name origins). Fits as a quiz kind in mode 2.

## Scoring, streaks, badges

- **Points:** unlock a place 10 (rare ×2), right quiz answer 5, "Gissa året" 0–10 by distance, photo spot 15, finished quest 50. **Opening the site link gives points too (2)**, so the game rewards reading the source.
- **Streak:** days in a row with at least one unlock or answer. A daily goal from "dagens datum" keeps it going.
- **Badges:** rule-based, from `data/game/badges.json`: count of places unlocked (5/25/100), all places of a kind (alla kyrkor, alla broar), a quest done, 10 years guessed within 5 years, a place from each century.
- **Storage:** one versioned object in local storage (`tuttemuj.game.v1`): visited place ids with date, answered question ids, points, streak, badge ids. Export/import as a file for a new phone. No server, no ranking list in v1.
- **Privacy:** positions are compared on the device and never stored or sent; only ids of places visited are kept, locally.

## Data model (Effect Schema sketches)

Goes in `packages/schema/src/game.ts` with `GAME_DATA_VERSION = 1` (#104). Reuses `SourceUrl` and existing ids (`PlaceEntity.id`).

```ts
const GeoPoint = Schema.Struct({ lat: Schema.Number, lng: Schema.Number });
const PlaceId = Schema.NonEmptyString; // id in data/entities/places.json

export const QuizKind = Schema.Literals(["when", "who", "what-was-here", "name-origin"]);
export const QuizQuestion = Schema.Struct({
  id: Schema.NonEmptyString, // stable: hash of kind + placeId + sourceUrl + answer
  kind: QuizKind,
  placeId: PlaceId,
  prompt: Schema.NonEmptyString, // our template text, sv
  answer: Schema.NonEmptyString,
  options: Schema.Array(Schema.NonEmptyString), // wrong options, 2–3
  sourceUrl: SourceUrl,
});

export const PhotoSpot = Schema.Struct({
  id: Schema.NonEmptyString,
  imageUrl: SourceUrl, // loaded from the site, never rehosted
  pageUrl: SourceUrl, // = sourceUrl of the page
  placeId: PlaceId,
  year: Schema.optionalKey(Schema.Int),
  spot: GeoPoint,
  bearing: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 359 }))),
  precision: Schema.Literals(["camera", "place"]), // camera = from image-scenes (#100)
});

export const Challenge = Schema.Struct({
  // one thing to do at a place
  id: Schema.NonEmptyString,
  kind: Schema.Literals(["visit", "quiz", "guess-year", "photo-spot"]),
  placeId: PlaceId,
  ref: Schema.optionalKey(Schema.String), // QuizQuestion.id or PhotoSpot.id
  points: Schema.Int,
  sourceUrl: SourceUrl,
});

export const QuestStep = Schema.Struct({
  placeId: PlaceId,
  hint: Schema.NonEmptyString, // our own short line, sv
  challenge: Challenge,
  sourceUrl: SourceUrl,
});
export const Quest = Schema.Struct({
  id: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  theme: Schema.Literals(["1808", "fires", "topelius", "other"]),
  steps: Schema.Array(QuestStep), // 4–6, in walking order
  reviewed: Schema.Boolean, // only reviewed quests ship
});

export const BadgeRule = Schema.Union([
  Schema.Struct({ type: Schema.Literal("places"), count: Schema.Int }),
  Schema.Struct({ type: Schema.Literal("kind"), kind: PlaceKind }),
  Schema.Struct({ type: Schema.Literal("quest"), questId: Schema.String }),
  Schema.Struct({ type: Schema.Literal("guess-year"), within: Schema.Int, count: Schema.Int }),
]);
export const Badge = Schema.Struct({
  id: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  rule: BadgeRule,
});
```

The local progress object (`GameProgress`) is a schema in the web app's model, decoded on load, not a data file.

### Files

| File                         | Built by                        | Contents                   |
| ---------------------------- | ------------------------------- | -------------------------- |
| `data/game/cards.json`       | `game:build` (offline)          | one card per located place |
| `data/game/quiz.json`        | `game:build`                    | `QuizQuestion[]`           |
| `data/game/photo-spots.json` | `game:build`                    | `PhotoSpot[]`              |
| `data/game/quests.json`      | hand + review, checked by build | `Quest[]`                  |
| `data/game/badges.json`      | hand                            | `Badge[]`                  |

`game:build` runs inside `pnpm data:rebuild`, is deterministic (stable ids, sorted output) and fails if any item lacks a `sourceUrl` or points to a place without a location.

## Build order

1. Schemas + `game:build` for cards, quiz, photo spots (fallback precision) — #104.
2. Collection book + "Gissa året" in the PWA (local storage, unlock radius) — needs the v1 PWA shell (#48).
3. Quiz at a place, then badges and streaks.
4. Three reviewed quests (1808, fires, Topelius) + quest UI.
5. Real camera points from `/images-describe` (#100) → "Stå där fotografen stod".
6. Retro map mode on top of the 3D world (#102, #105).

## Owner decisions

1. Unlock radius: 40 m (proposed), or larger for places that are areas (islands, districts)?
2. Points for opening the site link: yes (proposed), or keep site visits out of scoring?
3. Quests: curated by hand with Claude's help offline and reviewed by you, OK? Which 3 themes first?
4. Photo-spot fallback (`precision: "place"`) shipped before real camera points, or wait for #100?
5. Game in v1 or as v1.x after the 10 buttons ship?
