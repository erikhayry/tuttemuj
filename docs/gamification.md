# Gamification plan (v2)

Plan only (issue #196, epic #97). Replaces the game-mode plan of #101 / PR #107.

**Not a game. A light layer on the v1 app.** The v1 app (location + 10 buttons, `docs/v1-plan.md`) stays the product. Gamification rewards what people already do in it: walk to places, open answers, and read the source page on nykarlebyvyer.nu. You collect **badges (märken)** and find **gems (pärlor)**, and see them in **your collection (Min samling)**.

## Rules it keeps

- **No AI at request time.** Badges and gems are built offline into `data/game/*.json` and only read by the app.
- **Send people to the site.** Every gem and every badge step links to a `sourceUrl`. Opening that link is itself rewarded. Text is our own short Swedish (templates, our summaries and pitches), never page text.
- **Images load from nykarlebyvyer.nu** and link to their page. Never rehosted.
- **No accounts in v1.** Progress lives in local storage. The location never leaves the device: "am I at the place?" is checked on the phone against the points in the data files. Only place ids, gem ids and dates are stored.
- **Quiet.** No points, no ranking list, no timers. A small toast when you earn something; everything else waits on the collection page.

## Data we have (2026-12-25)

Counted from `data/pages/**`, `data/entities/places.json`, `data/images.jsonl`, `data/frontier.jsonl` and the image scenes on branch `agent/131-images-describe-300`, with scratch scripts.

| What                                               | Count                                              |
| -------------------------------------------------- | -------------------------------------------------- |
| Page files / located places                        | 8,407 / **411**                                    |
| Located places with ≥ 10 pages / with 1–2 pages    | 209 / 120                                          |
| Located places per button with a result            | 130 (`why-the-name`) to 330 (`what-happened-here`) |
| Events at a located place / distinct day+month     | 7,449 / **365** (every day of the year)            |
| Events at a located place by century               | 1600s 222, 1700s 367, 1800s 2,140, 1900s 4,136     |
| Story pitches (`comicCandidate`) high / medium     | 873 / 1,107 (772 high at a located place)          |
| Jev-scored images / photo > 0.5 and building > 0.7 | 15,348 / 7,132                                     |
| Image scenes / with a camera point                 | 1,431 / **234** (#100, #131 … #217)                |
| Located districts + villages / islands             | 35 / 16                                            |

Located places per button: who-lived 235, what-was-here 260, old images 321, what-happened 330, on-this-day 275, why-the-name 130, stories 264, who-worked 192, old maps 136.

## Badges (märken)

A badge is a rule over the local progress object (see Data model). Rules are checked on the phone after each action. "Have it?" says whether the data exists today, with the number of places or items the rule can draw from.

### Walking (visit = you were within 50 m of a located place)

| Id               | Name (sv)        | Rule                                    | Have it?                    |
| ---------------- | ---------------- | --------------------------------------- | --------------------------- |
| `first-step`     | Första steget    | visit 1 place                           | yes, 411 places             |
| `walker-10`      | Flanör           | visit 10 places                         | yes                         |
| `walker-25`      | Stadsvandrare    | visit 25 places                         | yes                         |
| `walker-100`     | Nykarlebykännare | visit 100 places                        | yes                         |
| `hidden-corners` | Bakgatorna       | visit 5 places that have only 1–2 pages | yes, 120 places             |
| `islands`        | Öhopparen        | visit 3 islands                         | yes, 16                     |
| `villages`       | Bybon            | visit 3 villages or districts           | yes, 35 points (no borders) |

### What was here (place uses at visited places)

| Id         | Name (sv)     | Rule                            | Have it?      |
| ---------- | ------------- | ------------------------------- | ------------- |
| `churches` | Kyrkvandraren | visit 3 places used as a church | yes, 5 places |
| `schools`  | Skolgången    | visit 5 school places           | yes, 43       |
| `harbours` | Hamnkaptenen  | visit 3 harbours or shipyards   | yes, 13 + 10  |
| `mills`    | Mjölnaren     | visit 3 mills or sawmills       | yes, 11 + 5   |
| `shops`    | Handelsmannen | visit 5 shops, banks or cafés   | yes, 29+18+19 |

### Themes (open answers or source pages tagged with a theme)

| Id           | Name (sv)       | Rule                                         | Have it?                            |
| ------------ | --------------- | -------------------------------------------- | ----------------------------------- |
| `t-1808`     | 1808            | open 5 pages about the war of 1808–09        | `themes.json`: 195 pages, 27 places |
| `t-fires`    | Stadsbränderna  | open 5 pages about the town fires            | `themes.json`: 156 pages, 26 places |
| `t-topelius` | Topelius stad   | open 5 pages naming Topelius                 | `themes.json`: 485 pages, 4 places  |
| `t-seminar`  | Seminaristen    | open 5 pages about the seminary              | `themes.json`: 395 pages, 7 places  |
| `t-sea`      | Sjöfarare       | open 5 pages about ships and shipping        | `themes.json`: 247 pages, 2 places  |
| `t-railway`  | Banvakten       | open 5 pages about the railway               | `themes.json`: 144 pages, 3 places  |
| `trail-*`    | (one per trail) | visit every place of a reviewed trail (#110) | 3 draft trails on PR #153           |

Theme tags come from `themes:build` (#199): keyword rules on our own titles, topics, summaries and event years, scored so a passing mention does not count. Reviewed precision on 15 random pages per theme is about 70–90%.

### Buttons, time and the site

| Id                | Name (sv)     | Rule                                                 | Have it?            |
| ----------------- | ------------- | ---------------------------------------------------- | ------------------- |
| `curious`         | Nyfiken       | use all 10 buttons at least once                     | yes                 |
| `images-25`       | Bildjägaren   | open 25 old images                                   | yes, 321 places     |
| `names-5`         | Namnforskaren | open "Varför heter det så?" at 5 places              | yes, 130 places     |
| `maps-5`          | Kartläsaren   | open old maps at 5 places                            | yes, 136 places     |
| `centuries`       | Tidsresenären | open events from the 1600s, 1700s, 1800s and 1900s   | yes                 |
| `today-3`/`-30`   | Dagens datum  | find an "on this day" event on 3 / 30 different days | yes, 365 day+months |
| `reader-10`/`-50` | Läsaren       | open 10 / 50 source pages on nykarlebyvyer.nu        | yes                 |
| `streak-3`/`-7`   | I farten      | use the app 3 / 7 days in a row                      | yes                 |

### Gems

| Id             | Name (sv)         | Rule                                                                   | Have it?                           |
| -------------- | ----------------- | ---------------------------------------------------------------------- | ---------------------------------- |
| `gem-1`/`-10`  | Pärlfiskaren      | find 1 / 10 gems                                                       | after Follow-up 1                  |
| `gem-kinds`    | Allt i ett        | find a story, a photo and a fact gem                                   | after Follow-up 1                  |
| `photographer` | Fotografens plats | stand within 20 m of a camera point (`public/game/cameras.json`, #259) | 234 camera points; grows with #100 |

### Photo hunt (#221)

One badge per named viewpoint, earned within 30 m of it (room for GPS error), and one for all of them. The badge lists the old photos taken there, loaded from the site and linking to their pages (scene kind photo, postcard or portrait; before the 2000s or undated; no sensitive pages).

| Id                                   | Name (sv, after "Fotografens plats:") | Photos |
| ------------------------------------ | ------------------------------------- | ------ |
| `view-storbron-sydvast`              | Storbron sydväst                      | 14     |
| `view-storbron-nordvast`             | Storbron nordväst                     | 9      |
| `view-alvstranden-soder-om-storbron` | Älvstranden söder om Storbron         | 6      |
| `view-storbron-vastra-brofastet`     | Västra brofästet                      | 10     |
| `view-karleksstigen`                 | Kärleksstigen (point is approximate)  | 5      |
| `view-all`                           | all five viewpoints                   |        |

The radius is `VIEWPOINT_BADGE_RADIUS_M` in `apps/crawler/src/game/badge-list.ts`.

**42 badges** (each level and each of the 3 trails counted). 36 are in `badges.json`; the 3 trails wait on review (#153), the 3 gem badges are not in the catalogue yet.

## Gems (pärlor)

**A gem is a precomputed, located, rarely seen story, old photo or fact with a high offline score, at most 2 per place, revealed when you stand within 60 m and open it.**

### Kinds and score

Each candidate gets a score from 0 to 10. Inputs are all offline data we already have.

| Kind    | Must have                                                                                  | Adds to the score                                                                                                     | Candidates today                  |
| ------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `story` | story pitch, page about a located place, `pageType` story or article                       | pitch high +4 (medium +1); `pageType` story +2; place has ≤ 10 pages +2 (hidden); people named +1; ≥ 2 pages agree +1 | 749 pages (high), 248 places      |
| `photo` | one located place, a year (page or scene decade), a photo (review, else Jev `photo > 0.5`) | year < 1950 +2, < 1900 +4; on only 1 page +2; building visible +1; camera point +2; review gem flag +3                | 208 (pre-1950, 1 page), 78 places |
| `fact`  | located place                                                                              | name origin +3; oldest dated event at the place +2; exact day before 1900 +2; owners over ≥ 100 years +2              | 130 name origins                  |

Selection: drop scores below 6; keep the best per kind per place and at most 2 per place; sort by score. Rarity by score: 6–7 `vanlig`, 8–9 `sällsynt`, 10 `legendarisk`. Target: about 250–400 gems over the ~280 places that have a candidate today (284 of 411). The top 50 are reviewed by the owner before they ship (`reviewed: true`).

The "why" line is our own words: a template ("Den äldsta bilden härifrån, 1898") or the story pitch and summary we wrote at extraction. Never page text.

**Built (#198):** `pnpm --filter @tuttemuj/crawler gems:build` (part of `data:rebuild`; `--report` also writes `docs/gems-top50.md`). Code in `apps/crawler/src/gems/`. Choices made while building:

- One gem per story page or photo: a pitch set in 3 places goes to the best-scoring (most hidden) one.
- Photo years before 1840 are skipped: they are the year the image shows (a church built 1708) or a drawing.
- Name origins that say the origin is unknown ("okänt", "oklart") score nothing.
- A fact gem's why-line only uses facts from its own `sourceUrl`; the score may count facts from other pages.
- Camera points are read from `data/derived/image-scenes.jsonl` (#131) when it exists. Without them photo gems are few (8 on 2026-12-24).

**Round 2 (#203):**

- **Image scenes.** A photo gem's point is the camera point when the scene has one (+2). When the page's image fact gives no year or no single place, the scene's decade ("ca 1930-talet") and the places the page ties it to (`via: "page"`) are used. Scenes of kind drawing, map or document are no photo gems.
- **Image reviews.** A review (`data/sources/image-reviews.json`, #117) wins over Jev's scores. An image the review flagged as a gem gets **+3** and needs no year: Claude looked at the image itself and judged it a striking, good-quality old picture, a stronger signal than any score we compute from text. +3 is the weight planned for the #85 image gem score, which this flag replaces. Its why-line adds the review's `gemReason` (our words, never the caption).
- **Owner verdicts.** `data/sources/gem-reviews.json` (`GemReviews`): `{ id, verdict: "keep" | "drop" }` or `{ id, verdict: "edit", why }`. `drop` removes the candidate before selection, so the next best takes its slot; `keep` and `edit` set `reviewed: true` (`edit` also replaces the why-line). The build warns about verdicts whose gem is no longer built.
- **Owner spans per page.** "Owners over ≥ 100 years" is now the longest span on one page, and an owner relation matches a place by its own name first (its other names only if that matches nothing). harald showed 382 years: 1549 from one page, 1931 from another, plus the mill's owners via the mill's other name "Harald". Now 377 (1549–1926, all on `olsonr/hemkyfo/harald.htm`).
- **Result (2026-12-24):** 193 gems on 164 places (round 1: 189 on 163): story 160 (160), photo 14 (8), fact 19 (21). Rarity: 62 vanlig (59), 122 sällsynt (121), 9 legendarisk (9). Only 7 of the 17 review gems tie to exactly one located place; the rest wait on coordinates or name one place too many. Two fact gems fell below 6 when spans stopped crossing pages (aminne, herlers-museum).

### How you find one

1. You press "Använd min plats". If a gem is within 200 m, the button screen shows "Det finns en pärla i närheten" (no arrow, no distance).
2. Within 60 m, the result that holds the gem gets a "Pärla" ribbon. Opening it shows "Du hittade en pärla!", our why-line and the link to the page.
3. The gem goes into the collection. Found gems stay findable for others; nothing is shared.

## Collection and streaks

- **Min samling** has three parts: Platser (visited places as cards, from `cards.json`), Pärlor (found gems, with rarity), Märken (earned in colour, others grey with the rule as a hint).
- **Streak:** days in a row with at least one opened answer. Shown as a small number, never as a warning. No levels in v1; maybe later from the number of badges.
- **Export / import** of the progress object as a file, for a new phone.

## Where it shows in the v1 UI

Small additions to the screens of #60; no new flow.

1. **Button screen:** a star with the count of badges in the header (opens Min samling), and the "pärla i närheten" hint.
2. **Result screen:** "Pärla" ribbon on gem items; opening the source link records `sourceOpened`.
3. **Toast** (3 s, bottom): "Nytt märke: Kyrkvandraren" or "Du hittade en pärla!".
4. **Min samling:** one new screen with the three parts above.
5. **Settings:** "Visa märken och pärlor" on/off (default on), "Rensa min samling", export/import.

**Built (#111, PRs #254, #255, #256, #258):** progress in local storage (`Progress`, `tuttemuj.progress.v1`), badge checks and toasts, Min samling (tabs Platser, Pärlor, Märken), gems in results and settings, in `apps/web/src/game/` and `apps/web/src/view/`. The app fetches `public/game/{badges,gems,places}.json`, built by `apps/web/scripts/game-data.ts` before `dev`/`build`. Defaults used: hint 200 m, visit 50 m, gem 60 m, toast 3 s, no quiz or points, the six themes; all gems ship until the owner has reviewed them (`SHIP_UNREVIEWED_GEMS`).

## Data model (Effect Schema sketches)

Goes in `packages/schema/src/gamification.ts` with `GAMIFICATION_DATA_VERSION = 1`. Reuses `SourceUrl`, `ButtonId` and place ids from `data/entities/places.json`.

```ts
const PlaceId = Schema.NonEmptyString;
const GeoPoint = Schema.Struct({ lat: Schema.Number, lng: Schema.Number });
const Theme = Schema.Literals(["1808", "fires", "topelius", "seminary", "sea", "railway"]);

// A tagged union, like Zod's discriminatedUnion on "type".
export const BadgeRule = Schema.Union([
  Schema.Struct({ type: Schema.Literal("places"), count: Schema.Int }),
  Schema.Struct({
    type: Schema.Literal("placesIn"),
    placeIds: Schema.Array(PlaceId),
    count: Schema.Int,
  }),
  Schema.Struct({ type: Schema.Literal("theme"), theme: Theme, count: Schema.Int }),
  Schema.Struct({
    type: Schema.Literal("buttons"),
    buttonIds: Schema.Array(ButtonId),
    count: Schema.Int,
  }),
  Schema.Struct({ type: Schema.Literal("centuries"), centuries: Schema.Array(Schema.Int) }),
  Schema.Struct({ type: Schema.Literal("onThisDay"), days: Schema.Int }),
  Schema.Struct({ type: Schema.Literal("sources"), count: Schema.Int }),
  Schema.Struct({ type: Schema.Literal("streak"), days: Schema.Int }),
  Schema.Struct({
    type: Schema.Literal("gems"),
    count: Schema.Int,
    kinds: Schema.optionalKey(Schema.Array(GemKind)),
  }),
  Schema.Struct({ type: Schema.Literal("cameraSpot"), count: Schema.Int }),
  Schema.Struct({
    type: Schema.Literal("viewpoint"),
    viewpointId: Schema.String,
    location: GeoPoint,
    radiusM: Schema.Int,
  }),
  Schema.Struct({ type: Schema.Literal("viewpoints"), viewpointIds: Schema.Array(Schema.String) }),
]);

// placeIds lists are resolved offline (e.g. "all church places"), so the app only counts.
export const Badge = Schema.Struct({
  id: Schema.NonEmptyString,
  titleId: Schema.NonEmptyString, // message id; the text lives in @tuttemuj/messages
  hintId: Schema.NonEmptyString,
  rule: BadgeRule,
});

export const GemKind = Schema.Literals(["story", "photo", "fact"]);
export const Gem = Schema.Struct({
  id: Schema.NonEmptyString, // stable hash of kind + placeId + sourceUrl (+ imageUrl)
  kind: GemKind,
  placeId: PlaceId,
  point: GeoPoint, // the place point, or the camera point for photo gems
  sourceUrl: SourceUrl,
  imageUrl: Schema.optionalKey(SourceUrl), // loaded from the site, never rehosted
  why: Schema.NonEmptyString, // our own short Swedish
  score: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 10 })),
  rarity: Schema.Literals(["vanlig", "sällsynt", "legendarisk"]),
  reviewed: Schema.Boolean,
});

// Local only: decoded from local storage ("tuttemuj.progress.v1"), never sent anywhere.
export const Progress = Schema.Struct({
  version: Schema.Literal(1),
  visits: Schema.Record({ key: PlaceId, value: Schema.String }), // placeId → first ISO date
  buttonsUsed: Schema.Array(ButtonId),
  sourcesOpened: Schema.Array(SourceUrl),
  themesOpened: Schema.Record({ key: Theme, value: Schema.Int }),
  centuriesOpened: Schema.Array(Schema.Int),
  onThisDayDays: Schema.Array(Schema.String), // ISO dates
  gemsFound: Schema.Record({ key: Schema.String, value: Schema.String }), // gemId → date
  badges: Schema.Record({ key: Schema.String, value: Schema.String }), // badgeId → date
  activeDays: Schema.Array(Schema.String), // for the streak, last 60 kept
});
```

**Round 3 (#219):**

- **All image scenes so far** (1,431 images, 234 camera points, #217) and the sensitive-event filter (#210): a photo gem is skipped when its page is sensitive, like stories and facts.
- **Named viewpoints.** `data/sources/viewpoints.json` (`Viewpoints`) holds 4 standard church-and-bridge spots (#221 adds a 5th, `karleksstigen`): `storbron-sydvast` (17 cameras), `storbron-nordvast` (10), `alvstranden-soder-om-storbron` (6) and `storbron-vastra-brofastet` (9). Each sits at the middle of the camera points that cluster there (within 45 m and 25° of the view's bearing). A photo gem whose camera matches a viewpoint takes the viewpoint's point and gets `viewpointId`, so the player stands on the known spot, not on a guessed distance. Photo hunts can group images by `viewpointId`.
- **Result (2026-12-24):** 200 gems on 161 places (round 2: 193 on 164): story 155 (160), photo 25 (14), fact 20 (19). Rarity: 73 vanlig (62), 120 sällsynt (122), 7 legendarisk (9). 10 of the 25 photo gems have a camera point; 1 stands on a named viewpoint. Two legendary stories left with the sensitive filter.

### Files

| File                           | Built by                                     | Contents                                |
| ------------------------------ | -------------------------------------------- | --------------------------------------- |
| `data/game/gems.json`          | `gems:build` (offline)                       | `Gem[]`, sorted by id                   |
| `data/game/badges.json`        | `badges:build` from a hand list              | `Badge[]`, with `placeIds` resolved     |
| `data/game/themes.json`        | theme tagger (offline, reviewed)             | `sourceUrl → Theme[]`                   |
| `data/game/cards.json`         | exists (PR #164)                             | one card per located place, for Platser |
| `data/sources/viewpoints.json` | by hand, from clustered camera points (#219) | `Viewpoint[]`: named photo spots        |

Builds run in `pnpm data:rebuild`, are deterministic and fail if a gem lacks a `sourceUrl` or a located place, or if a badge cannot be earned (fewer places than its count).

## Existing game data: keep or drop

| Data (PR)                           | Verdict                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------ |
| `cards.json`, 409 cards (#139/#164) | **Keep.** The Platser part of Min samling.                               |
| Camera photo spots (#139/#164)      | **Keep.** Feed photo gems and the `photographer` badge.                  |
| Place-precision photo spots (#104)  | **Drop.** "The photo shows this place" is already the old-images button. |
| `quiz.json` (#104/#136/#185)        | **Drop from v1.** A quiz is a game. Keep the code for a later opt-in.    |
| Quests (#110/#153)                  | **Keep as trails** → `trail-*` badges: visit all places, no questions.   |
| Points, game modes (#107)           | **Drop.** Badges and gems only.                                          |

## Build order

1. `gems:build` + `Gem` schema → `data/game/gems.json`; owner reviews the top 50.
2. `badges.json` + `Badge` schema; the walking, uses, buttons, time and site badges first (23).
3. Progress in local storage + badge checks + toasts in the v1 PWA.
4. Min samling screen.
5. Theme tags → theme badges; trails from #153 once reviewed.

## Owner decisions

1. Gamification in v1, or v1.1 after the 10 buttons ship?
2. Gem hint: "en pärla i närheten" within 200 m (proposed), or fully hidden?
3. Visit radius 50 m, gem radius 60 m: OK, larger for islands and districts?
4. Drop the quiz and points from v1 (proposed)?
5. Themes: 1808, fires, Topelius, seminary, sea, railway: the right six?

## Sensitive events (#210)

Gamification never makes a gem, badge or quiz question from a violent death, execution, suicide,
fatal accident or war crime. The v1 buttons still show them.

- Word rules: `apps/crawler/src/game/sensitive-rules.ts`.
- Hand list: `data/sources/sensitive-events.json` (`include` / `exclude`; no `title` = whole page).
- `gems:build`: skips story and photo gems from a page whose title or pitch is sensitive, and fact
  gems' sensitive events and name origins.
- `badges:build`: the same for theme pages, centuries, on-this-day and name origins.
- Check: `pnpm --filter @tuttemuj/crawler sensitive:report --all`.
- A new quiz or quest builder must use `loadSensitiveFilter` too.
- Rules miss euphemisms, so the owner's gem review is still needed.
