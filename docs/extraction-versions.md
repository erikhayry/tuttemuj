# Extraction versions

`/extract-pages` is versioned. The `version` in `.claude/skills/extract-pages/SKILL.md` must equal `EXTRACTION_VERSION` in `packages/schema/src/entities.ts` (checked by `apps/crawler/src/extract/skill-version.test.ts`). Each page file in `data/pages/` records the version that produced it in `extractionVersion`.

`pnpm --filter @tuttemuj/crawler extract:next` picks pages that have no extraction, whose content changed, or whose `extractionVersion` is lower than the current one. So bumping the version queues every older page, and old data can be redone a version at a time (`extract:next <count>`). Pages with `pageType` `empty` or `menu` are the exception: they are only redone when their content changes, never for a version bump.

## Redo by model

`extract:next` also picks pages whose extraction was done by a model family in `REDO_MODEL_FAMILIES` (`packages/schema/src/extraction-model.ts`, today `haiku` and `sonnet`). They are redone in full with the current version, empty pages and menus included, and `/enrich-pages` leaves them alone. This is not a version bump: the instructions did not change, only the model that follows them. The nightly job runs the skills with Opus (`CLAUDE_MODEL`).

A page that Opus extracted but a lower-tier model enriched is only enriched again by `/enrich-pages`, never redone in full: on 2026-12-15 full redos of such pages lost most of the entries on long list pages (Tema Gårdsköp went from 173 events to 2, all of them on the page).

### Redo guard

`extract:save` will not let a redo replace a lower-tier page with far fewer facts (people, places, events and relations): under half of the old count, on a page with at least 10. It keeps the old page, deletes the draft and adds a row to `data/extract-review.jsonl` (`ExtractReview`), so the nightly run carries on. `extract:next` skips a page on that list until its content changes.

The list is a todo for a person: compare the kept page with the page text and fix it by hand if needed. Removing a row lets the nightly job try the redo again (the guard still applies).

## When to bump

Bump when the instructions or the draft schema change in a way that makes old pages worth redoing: new fields, a different way of writing summaries, a new rule for dates. Do not bump for typo fixes or for changes that old pages can simply live without. Bump the skill's `version` and `EXTRACTION_VERSION` together, then add a section below.

## Versions

### 3 (current)

Adds `built` and `demolished` to places (#123): `{ year, circa?, evidence }`, only when the page states the year, `evidence` a few Swedish words of our own. For the 3D world's historic mode. `PlaceMentionDraft` rejects a `demolished` year before the `built` year.

Pages extracted with version 2 are **not** redone in full for this bump: `ENRICHABLE_FROM_VERSION` (2) in `packages/schema/src/entities.ts` sends them to `/enrich-pages`, which adds the two fields (enrich 2). `needsEnrichment` picks a page with `extractionVersion` from `ENRICHABLE_FROM_VERSION` up to below `EXTRACTION_VERSION` and no current enrichment, and `extract:next` skips it. Set `ENRICHABLE_FROM_VERSION` to `EXTRACTION_VERSION` on a future bump that needs full redos.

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
- `/images-describe`: its `version` must equal `IMAGE_DESCRIBE_VERSION` in `packages/schema/src/image-scene.ts`. Each row of `data/derived/image-scenes.jsonl` records it in `skillVersion`. Version 1 (2026-12-24): subject, kind, era, places, camera point and landmarks (see `docs/images-describe.md`). A bump does not redo old rows; delete the rows you want described again.
