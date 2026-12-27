# Testing strategy

Decided on 2026-11-24. **No unit tests.** We test features from the outside, the way a user or a client meets them, plus properties that must always hold. Coverage means every feature has a test, not every line of code.

## The two kinds of test

| Kind                    | UI                                                                                                                                     | API                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Feature tests (e2e)** | [Playwright](https://playwright.dev): one test per user-visible feature                                                                | Playwright Test (`request` fixture): one test per endpoint feature                                                  |
| **Property tests**      | [Bombadil](https://github.com/antithesishq/bombadil): random exploration of the running app, checking properties written in TypeScript | Generated requests (Effect's own `Arbitrary`, built from the Effect Schemas), checking properties of every response |

Playwright Test is the runner for UI feature tests and for all API tests, so there is one runner and one report. Bombadil runs on its own against the app's URL.

## What a feature test is

A feature test covers one thing a user (or a client of the API) can do, end to end, with real code and a real database. It checks the outcome the user sees, not how the code gets there. Edge cases go in a feature test only when the user would notice them (location denied, no places nearby).

### Test names

A feature test name says who, and what they get, in words a reader understands without knowing the code. It reads as one line of the test report.

- UI: from the visitor's point of view, such as "As a visitor who said no to location, I learn how to allow it and can try again".
- API: from the app's point of view, "As the app, I get …".
- Property tests may keep rule-like names, such as "an unknown button id is always 400": they describe what must always hold.

Avoid system terms (manifest, catalog, endpoint names) in the name. Put them in a comment or in the test.

**Don't** write a test per function, mock internal modules, or test a branch just to raise coverage.

### UI features (v1)

One Playwright test each. Playwright sets the browser's position (`geolocation` plus the permission) to a fixed spot.

- Allowing location at Torget shows only the buttons that have results there.
- Each of the 10 buttons (`who-lived-here` … `nearby`) shows results, and each result links to its page on nykarlebyvyer.nu.
- `old-images-from-here` shows images loaded from nykarlebyvyer.nu, each linking to its page.
- Denying location shows an explanation and a way to try again.
- A spot with no located places shows the "nothing here yet" message and no buttons.
- The app installs as a PWA (manifest and service worker present).
- All visible text comes from the `sv` catalog.

### API features (v1)

One Playwright Test each, against the Effect server running on a seeded test database.

- `GET /places/near` returns located places nearest first.
- `GET /buttons` returns the buttons with results here, with counts.
- `GET /buttons/:id` returns results for each of the 10 buttons.
- Invalid input (bad coordinates, unknown button) returns 400 with the issues.

## Properties

### UI (Bombadil)

Bombadil clicks and reloads at random and checks these after every step. We export its default properties (no uncaught exceptions, no unhandled promise rejections, no error logs, no 4xx or 5xx responses) plus our own:

- Every result has a link to `https://www.nykarlebyvyer.nu/…`.
- Images are only loaded from nykarlebyvyer.nu.
- No button is shown that leads to an empty result.
- No raw message key (such as `buttons.who-lived-here.label`) is ever visible: all text resolved from the catalog.
- The app never calls anything but our API and nykarlebyvyer.nu (no AI, no Voyage).
- Nothing, such as a toast, covers a control: a tap on every button and link on screen (or in an open dialog) reaches it, also while toasts show. Toasts take no taps (`pointer-events: none`), so taps go through them (#286, #293).

Run it with `pnpm --filter @tuttemuj/web test:bombadil [time limit]` (default `1m`; needs `pnpm test:db`). It runs Bombadil against a test build (`vite build --mode bombadil`, in `dist-bombadil/`) on a 412×915 phone screen, with the spec in `apps/web/tests/bombadil/spec.ts`. The test build differs from the real app in two ways, and the normal build contains neither:

- **Fixed position.** Bombadil can allow location but not set a position, so `Locate` reads `?lat=…&lng=…` from the address (the run starts at Torget).
- **No site images.** Images are a 1×1 pixel, so random clicking never loads nykarlebyvyer.nu. Bombadil does not follow links off the app's origin. "Images only from nykarlebyvyer.nu" is therefore checked by the Playwright tests, and Bombadil checks that the page requests nothing but its own origin.

Exit code 2 means a property failed. The trace is in `apps/web/bombadil-results/`; replay it with the `--reproduce` command Bombadil prints.

### API

For generated input (positions inside and outside Nykarleby, every button id, random radii, malformed values):

- Every response validates against its Effect Schema.
- Every result has a `sourceUrl` on nykarlebyvyer.nu.
- The count from `GET /buttons` equals the number of results from `GET /buttons/:id`.
- Results are within the requested radius.
- No text field is longer than our own summaries can be, so page text never leaks.
- Bad input returns 400, never 500.

## Data pipeline

The crawler, extraction and loader are tested the same way: run the command on a small fixture and check what it writes. For example, `extract:save` rejects an invalid draft and stamps the skill version, `places:geocode` locates a known address, and the loader syncs a fixture into the test database. No tests of single functions.

- Crawl and refresh: `apps/crawler/tests/crawl.spec.ts` runs the crawl command for three nights against a local 4-page site. It needs no database or browser and runs in `pnpm test`.
- Crawled content: `crawl-content.spec.ts` crawls pages in old charsets with links and images of every kind, and checks the cache and the frontier.
- Site-fetch lock (#285): `site-lock.spec.ts` checks that the crawl, `images:classify` and `images:describe-next` stop (exit 75, no requests) while another fetcher holds the lock, and take over a stale one (older than 3 h, or its process gone).
- Extraction: `extract.spec.ts` runs `extract:next` and `extract:save` on one cached page (invalid drafts, version stamp, changed pages), and `dates:backfill`. It also checks that the data skills' versions match `packages/schema`.
- Places: `gazetteer.spec.ts` runs `gazetteer:build`, `places:geocode` and `places:unlocated` on cut-down sources; `entities.spec.ts` runs `entities:build` and `page-groups:build`.
- Coords tool: `apps/coords/tests/coords.spec.ts` starts the tool (ports 5375 and 8890) on a fresh copy of `apps/coords/tests/fixture` (three unlocated places, one proposal) and loads, saves, skips and ignores in a browser. It checks the copy's `manual-places.json` and `ignored-places.json`, and that the real `data/sources` did not change. Run it with `pnpm --filter @tuttemuj/coords test:e2e`; no database needed.
- All of them use `apps/crawler/tests/cli.ts`: a temporary folder set as `DATA_DIR` and `CACHE_DIR` (and `SITE_FETCH_LOCK`, so tests never touch `~/.cache/tuttemuj`), and each command run in its own process. Requests can only reach the local test site.

## Test data

Tests never touch production. `pnpm test:db` starts the local Supabase (`supabase start`, needs Docker), resets it to the migrations, and loads the fixture from `data/`. It refuses any database that is not on localhost, and writes the local URL and key to `.env.test` for the API tests.

The fixture (`apps/loader/src/fixture.ts`) is the places within 100 m of Torget, Storbron, Brostugan and Andra sjön, with the pages, events, uses, relations and image facts that belong to them: about 50 places and 2,800 pages.

Then run the tests:

- UI: `pnpm --filter @tuttemuj/web test:ui` (first time: `pnpm --filter @tuttemuj/web exec playwright install chromium`). It builds the app and starts its own servers on ports 5273 and 8788, plus `vite dev` on 5275 for the dev map test (project `dev`, `tests/dev`).
- Dev map (by hand): in `pnpm --filter @tuttemuj/web dev`, tap **Dev** (bottom left) for a map of Nykarleby that stands in for the GPS. Tap "Använd min plats", then click to teleport, drag the dot, or walk with the arrow keys / WASD (5 m, Shift 25 m); the app reacts as to real GPS. Toggles show places, gems, camera points and the 50 m / 200 m circles. Dev only: none of it is in `vite build`.
- API: `pnpm --filter @tuttemuj/api test:api`.
- Loader: `pnpm --filter @tuttemuj/loader test:loader`. Each test writes a small data folder, runs `sync` or `embed` on it and reads the tables back. `embed` talks to a fake Voyage server on localhost (`VOYAGE_URL`), never the real one. The tests empty the database first, so run `pnpm test:db` again before the UI or API tests.

Both use only the local database from `.env.test` (never `.env`) and refuse any other address.

## Existing unit tests

The repo has about 20 Vitest unit test files today. They stay until the code they cover is rewritten in Effect (#49, #50, #58). Each rewrite replaces them with feature tests for that area, and Vitest is removed when the last one goes.

## CI

`.github/workflows/ci.yml` runs lint, typecheck and unit tests (`check` job) on every PR and on `main`. The `e2e` job starts a local Supabase, seeds it (`pnpm test:db`), then runs the API feature and property tests (`pnpm --filter @tuttemuj/api test:api`) and the UI feature tests. Bombadil runs on every PR for 1 minute (the trace is uploaded when it fails) and for 20 minutes nightly (`.github/workflows/bombadil-nightly.yml`).
