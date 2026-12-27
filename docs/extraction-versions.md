# Extraction versions

`/extract-pages` is versioned. The `version` in `.claude/skills/extract-pages/SKILL.md` must equal `EXTRACTION_VERSION` in `packages/schema/src/entities.ts` (checked by `apps/crawler/src/extract/skill-version.test.ts`). Each page file in `data/pages/` records the version that produced it in `extractionVersion`.

`pnpm --filter @tuttemuj/crawler extract:next` picks pages that have no extraction, whose content changed, or whose `extractionVersion` is lower than the current one. So bumping the version queues every older page, and old data can be redone a version at a time (`extract:next <count>`). Pages with `pageType` `empty` or `menu` are the exception: they are only redone when their content changes, never for a version bump.

## Redo by model

`extract:next` also picks pages whose extraction was done by a model family in `REDO_MODEL_FAMILIES` (`packages/schema/src/extraction-model.ts`, today `haiku` and `sonnet`). They are redone in full with the current version, empty pages and menus included, and `/enrich-pages` leaves them alone. This is not a version bump: the instructions did not change, only the model that follows them. The nightly job runs the skills with Opus (`CLAUDE_MODEL`).

A page that Opus extracted but a lower-tier model enriched is only enriched again by `/enrich-pages`, never redone in full: on 2026-12-15 full redos of such pages lost most of the entries on long list pages (Tema Gårdsköp went from 173 events to 2, all of them on the page).

### Redo guard

`extract:save` will not let a redo replace a lower-tier page, or a long page redone in parts (version 3), with far fewer facts (people, places, events and relations): under half of the old count, on a page with at least 10. It keeps the old page, deletes the draft and adds a row to `data/extract-review.jsonl` (`ExtractReview`), so the nightly run carries on. `extract:next` skips a page on that list until its content changes.

The list is a todo for a person: compare the kept page with the page text and fix it by hand if needed. Removing a row lets the nightly job try the redo again (the guard still applies).

## When to bump

Bump when the instructions or the draft schema change in a way that makes old pages worth redoing: new fields, a different way of writing summaries, a new rule for dates. Do not bump for typo fixes or for changes that old pages can simply live without. Bump the skill's `version` and `EXTRACTION_VERSION` together, then add a section below.

## Versions

### 4 (current)

Merges two changes that were both drafted as version 3 (#108 and #123, combined for the long-page re-extract #109).

**Long pages in parts.** Long pages are analysed in parts (#108, findings in `docs/data/long-pages.md`). Facts stopped growing at about 40 per page however long the page was; lists were summarised instead of extracted.

- `extract:next` cuts page text over 30,000 characters into parts of about 20,000, each starting about 1,000 characters before the previous one ended. A part ends at a paragraph break (#146), or inside a very long paragraph at a sentence end or a `[bild n]` marker. The breaks are only in the marked text, so no `contentHash` changed and no version bump was needed. Each part is its own task (`text/<page>/part-1-of-3.txt`, draft `drafts/<page>/part-1-of-3.json`) with the page's title, URL and "Del n av m" on top. The count given to `extract:next` counts pages, not parts; `--max-parts N` caps the parts (#146).
- The skill writes one full draft per part. Part 1 carries the page's title, summary and page type; facts come from every part.
- `extract:save` saves a page once all its parts have valid drafts, merged: people and places one per normalized name (the record with the most fields wins, the others' names become alternate names), events one per year and title, relations one per person, place and relation (widest years), images one per `[bild n]`, topics joined, the first "high" comic candidate.
- The redo guard also checks long pages redone in parts: a merged page with more facts is saved, one with fewer than half the old facts is set aside.
- Only long pages are redone for this bump: a page saved with version 2 is re-extracted only if its text is cut into parts (`LONG_PAGES_ONLY_SINCE_VERSION`). Version 1 pages follow the old rules (enriched pages are not redone).
- For version 4 the same holds: a page saved with version 2 or 3 is re-extracted only if its text is cut into parts; this check comes before the enrichment check, so a long page is re-extracted in parts (and gets `built`/`demolished` that way) rather than enriched.

**Built and demolished years.** Also adds `built` and `demolished` to places (#123): `{ year, circa?, evidence }`, only when the page states the year, `evidence` a few Swedish words of our own. For historic data. `PlaceMentionDraft` rejects a `demolished` year before the `built` year.

Pages extracted with version 2 or 3 that are not long are **not** redone in full for this bump: `ENRICHABLE_FROM_VERSION` (2) in `packages/schema/src/entities.ts` sends them to `/enrich-pages`, which adds the two fields (enrich 2). `needsEnrichment` picks a page with `extractionVersion` from `ENRICHABLE_FROM_VERSION` up to below `EXTRACTION_VERSION` and no current enrichment, and `extract:next` skips it. Set `ENRICHABLE_FROM_VERSION` to `EXTRACTION_VERSION` on a future bump that needs full redos.

### 2

The v1 fields (#53, #55) are part of the full extraction, so a new page gets everything in one pass:

- `pageType`: always set. `extract:save` still overrides it with `empty` or `menu` when the summary and facts say the page has no content of its own.
- `relations`: person–place relations (lived, owned, built, ran, worked, born, died) with `startYear` and `endYear` when stated. Always set (`[]` when none).
- `images`: per image (`[bild n]`), the places it shows and its year, only when the page says. Always set. Whether an image is a photo, and whether it shows buildings or people, is answered per image by Jev (`docs/images.md`), not here.
- On each place: `uses` (what it was used for, with years) and `nameOrigin`.
- `extract:save` rejects a draft whose relations or images name a person or place that is not on the page, or an image number that does not exist.

Missing means "not assessed"; an empty list means "assessed, nothing found". On a page with an `enrichments` stamp, every place was assessed, so a place without `uses` has none.

Pages extracted with version 1 are not redone for this bump: `/enrich-pages` adds the same fields to them (see below). Only pages whose content changes, or that have neither v1 fields nor a waiting enrichment, are re-extracted.

### 1

The first full extraction. Per page:

- `summary` in Swedish (2–3 sentences, first sentence stands alone), `topics`.
- `people` with optional birth and death years, roles and alternate names.
- `places` with kind, address and alternate names. Coordinates (`geo`) are added by `extract:save` from the gazetteer, never by the analyst.
- `events` with a date as precise as the page allows (`year`, `month`, `day`, `circa`, `endYear` for spans, original wording in `text`), and the people and places involved.
- `comicCandidate`: always decided (`null` or a candidate with pitch and reason).
- Only facts the page states. Nothing is filled in from memory.

## Enrichment versions

`/enrich-pages` adds the v1 fields to pages that were extracted before them, without redoing the page. The `version` in `.claude/skills/enrich-pages/SKILL.md` must equal `ENRICH_VERSION` in `packages/schema/src/entities.ts` (checked by the same test). A page it has done carries `enrichments: [{ skill, version, model, enrichedAt }]`.

`pnpm --filter @tuttemuj/crawler enrich:next` picks pages that were extracted before v1 (no `pageType`) or that have an older enrichment stamp. It skips empty pages and menus, and pages whose content changed on the site (`/extract-pages` redoes those in full). An enriched page is not queued again when `EXTRACTION_VERSION` is bumped: it already has the fields the bump was for.

Bump `ENRICH_VERSION` and the skill's `version` together when the instructions or the draft change so that enriched pages are worth redoing.

### enrich 2 (current)

Adds `built` and `demolished` per place (#123, see version 3 above). Also picks the full version-2 extractions (`ENRICHABLE_FROM_VERSION`), so every page gets the two fields without a full redo. For those pages the pass also re-decides `pageType`, `relations` and `images`, like any enrichment.

`enrich:next <count> --urls <file>` limits a batch to the URLs in the file (one per line), e.g. pages about buildings.

### enrich 1

The first add-on pass, per page: `pageType` (always), `relations`, `images` (only images the page says something about) and, on places that have them, `uses` and `nameOrigin`. Only facts the page states. People and places are never added: names must match the ones already on the page.

## Other versioned skills

- `/coords-propose`: its `version` must equal `COORDS_PROPOSE_VERSION` in `packages/schema/src/coords-proposal.ts`. Each proposal records it in `skillVersion`. A version bump does not redo old proposals; delete the entries you want proposed again from `data/sources/coord-proposals.json`.
- `/images-describe`: its `version` must equal `IMAGE_DESCRIBE_VERSION` in `packages/schema/src/image-scene.ts`. Each row of `data/derived/image-scenes.jsonl` records it in `skillVersion`. Version 1 (2026-12-24): subject, kind, era, places, camera point and landmarks (see `docs/images-describe.md`). Version 2 (2026-12-24, #131): use `osmCentre` (OSM footprint centroid) over a place's rough point when working out a camera point; aerial photos and the town model get no camera point and say so in `subject`; optional `colourised: true` for colourised copies of old photos, where the page year counts (#148). Version 3 (2026-12-24, #208): a camera point may leave out `bearing` for a panorama; optional `gem: true` and `gemReason`; the queue's "names the spot" test reads only the caption and only spot phrases; OSM centres come from `centre` in `data/sources/place-osm.json`. Version 4 (2026-12-24, #213): the spot test also catches "sett norrifrån" and "i riktning mot"; byte-identical copies on other pages are linked automatically (`fingerprint`, `sameAs`), same-name files are pointed out for a manual `sameAs`; caption colour hints (`colourHint`); gems at most 2 per 20. Version 5 (2026-12-27, #267): `images:describe-next --brief` (no page title or alt text, one JSON line per image); at most 10 images per run, even when a batch asks for 20; at most 1 gem per run of 10. The drafts and rows are unchanged. Version 6 (2026-12-27, #273): era decades from 1500 (was 1850); optional `aiGenerated: true` (no camera, no era); `fingerprint.dhash` for near-identical copies (`maybeCopyOf`); the colour hint also fires on a file name ending in "c" and the skill names the ✦ mark; series pages go to the back of the queue and the queue count is images, not pages; agents commit batches on a branch with a PR, the owner straight to `main`. Version 7 (2026-12-27, #132): `images:describe-next` takes a machine-wide lock and exits 75 when another run holds it (the skill stops); `images:describe-save` releases it; the nightly extract job runs three runs of 10. The drafts and rows are unchanged. Version 8 (2026-12-27, #292): the skill says `--brief` adds tall landmarks within 1.5 km on top of the 8 closest places (the full output now adds them too) and quotes the shared site-fetch lock's exit-75 message; the colour hint is only a hint, since a file name ending in "c" also matches modern colour photos: check the picture before setting `colourised`. The drafts and rows are unchanged. Version 9 (2026-12-27, #309): step 6 runs `pnpm data:rebuild` before the commit (CI fails on stale derived data, #306); `images:describe-next` mixes each run of 10 over site sections (URL folders) and places, so one series (class photos, Lucia) does not fill a run; `maybeCopyOf` also fires on the same file stem give or take a last F, V or C, which catches rows described before dHash. The drafts and rows are unchanged. Version 10 (2026-12-27, #314): the queue puts outdoor views of located places first (page facts name a located place, Jev `buildingVisible` > 0.5, `peopleSubject` < 0.5) and portraits, indoor and event photos last, and run mixing stays inside one tier; `--brief` adds `factPlaces`, each `fact.places` name with the gazetteer main name it maps to (or `unmatched`). The drafts and rows are unchanged. Version 11 (2026-12-27, #322): the skill's copy rule matches `find-copy.ts` after #319 (a last C, D, F, P or V is cut from the name; names one letter apart count only with a dHash within 20 bits); rows linked by `sameAs` share one camera point (`withSameAsCameras`), so only one copy needs a `camera`; a file name ending in "c" is only a soft colour hint. The drafts and rows are unchanged. Version 12 (2026-12-27, #340): optional `mirrored: true` for mirror-image scans (no bearing: `images:describe-save` rejects one, and builders drop any, keeping the point, via `currentScenes`); `data/derived/landmark-looks.json` (`landmark-looks:build`, part of `pnpm data:rebuild`) lists how the most-seen landmarks look, from our own saved `places[].evidence` only; re-describes: an image listed in `data/sources/image-redescribe.json` (`url`, `since`, `reason`) is handed out first while its latest row is older than `since`, and its new row wins over the old one (`latestScenes`: the later row for a URL wins). Old rows are unchanged. Version 13 (2026-12-27, #362): optional `yearMismatch: true` when the picture clearly contradicts the page's year for it (a reprinted old photo, a date stamp), with or without `era`; builders and the loader drop the page year for it (`pageYearClashes` in `packages/schema/src/image-year.ts`); byte-identical copies do not inherit it. `jt/kovjoki87.jpg`, `pensarl/1maj19_1.jpg` and `alladessa/027bergfeldtc.png` are queued for a re-describe. Old rows are unchanged. Version 14 (2026-12-27, #374): a place the page and `nearby` do not list may be added when text printed on the image names a gazetteer place (evidence `printed text: …`) or when it is one of the landmarks in `data/derived/landmark-looks.json` and the picture clearly matches its looks (evidence `landmark looks: …`), both `via: "landmark"`, never from memory; `images:describe-save` checks the tag and that a landmark-looks name is in that file, and `--brief` ends with a `{"landmarkLooks":[…]}` line; Christmas-star photos (`bilder/stjarn/`) go last in their tier. Old rows are unchanged. Version 15 (2026-12-28, #385): when a batch leaves out a page image fact's place because the picture clearly contradicts it, it adds a row to `.cache/images-describe/exclusions.json` (`imageUrl`, `place`, `reason`, `reportedIn` the batch issue URL); `images:describe-save` checks and appends it to `data/sources/image-place-exclusions.json` without duplicates (`images:exclude-place` does the same by hand). Never for "unsure". The drafts and rows are unchanged. Version 16 (2026-12-28, #390): one `kind` rule: a printed or published card is `postcard` whatever it shows, aerial views included (batches had used `photo` for some aerial cards); builders read the union of places across a `sameAs` group (`withSameAsPlaces` in `currentScenes`), so a copy needs only the places it adds. Old rows are unchanged. A bump does not redo old rows; list the ones you want described again in `data/sources/image-redescribe.json`.
