# Crawling

The site owner is OK with polite crawling. The crawler fetches **one page at a time**, waits **5 s** between requests, sends a User-Agent that identifies the project, and stops after **1000 pages per run**.

## Data

| Path                  | In git | What it holds                                                                                |
| --------------------- | ------ | -------------------------------------------------------------------------------------------- |
| `data/frontier.jsonl` | yes    | Every known URL with its crawl status, content hash and Last-Modified header. Sorted by URL. |
| `data/runs.jsonl`     | yes    | One summary line per run.                                                                    |
| `.cache/pages/**`     | **no** | Raw HTML, decoded to UTF-8, so pages can be re-analysed without fetching them again.         |

| `data/pages/**.json` | yes | Structured facts extracted from each page (see below). |
| `.cache/extract/**` | **no** | Plain text of the pages and draft files for the current analysis batch. |

Page text is never committed (see CLAUDE.md).

## Commands

```sh
pnpm --filter @tuttemuj/crawler seed    # add URLs from the outdated sitemap (safe to re-run)
pnpm --filter @tuttemuj/crawler crawl   # fetch the next batch
```

Pages are crawled in priority order, with place-related sections first (houses, street names, maps, walks). See `apps/crawler/src/url.ts`. Links found on each fetched page are added to the frontier.

The site is crawled out, so each run first re-fetches the entry page (`ENTRY_URL`, default `/sidor/nyheter/nyinfort.htm`), where new content is posted. Links on it that are not yet in the frontier are added and crawled in the same run. The old news archive (`/sidor/nyheter/old<YYMM>.html`) is no longer crawled, even where its URLs are already in the frontier. If the entry page cannot be fetched, the run carries on with the pending pages.

Settings come from environment variables: `CRAWL_LIMIT`, `CRAWL_DELAY_MS` (minimum 1000), `CRAWL_TIMEOUT_MS`, `CRAWL_MAX_ATTEMPTS`, `REFRESH_LIMIT`, `ENTRY_URL` and `USER_AGENT`.

### Refresh: picking up changed pages

After the pending pages, what is left of `CRAWL_LIMIT` (at most `REFRESH_LIMIT`, default 1000; `0` turns it off) re-checks pages that are already `fetched`, oldest check first (`lastCheckedAt`, or `lastAttemptAt` for rows from before it). Same delay, one request at a time. With about 8,700 pages, one full round takes about 9 nights.

Each check sends `If-Modified-Since` with the page's stored `lastModified`. The site answers **304 Not Modified** when nothing changed (checked by hand on 2026-12-25), so an unchanged page costs one small request and nothing is downloaded.

| Answer           | What happens                                                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 304              | Only `lastCheckedAt` is set. The hash stays, so `extract:next` does not pick the page again.                                                                                                                                   |
| 200              | Cache, `contentHash`, images and `lastModified` are updated and new links join the frontier. If the hash changed, `extract:next` analyses the page again. A 200 with the same text counts as unchanged.                        |
| Missing          | First miss: the page stays `fetched` with `missingSince`, and is checked again next night. A second miss at least 12 hours later marks it `gone`. Its `data/pages` file is kept; what the app shows for it is not decided yet. |
| Error or timeout | Nothing changes except `lastAttemptAt` and `error`. The page stays `fetched` and is first in line next run.                                                                                                                    |

The run line in `data/runs.jsonl` gets `checked` and `changed`. Refresh misses and errors count in `gone` and `failed` too.

## Nightly runs (macOS)

Use a **dedicated clone** on `main`, so the job never touches your work in progress:

```sh
git clone https://github.com/erikhayry/tuttemuj.git ~/tuttemuj-crawler
cd ~/tuttemuj-crawler && pnpm install
./scripts/install-launchd.sh
```

Every night at 03:15, `scripts/nightly.sh` does the following:

1. Pulls the latest `main`.
2. Crawls the next batch.
3. Classifies the next batch of images with TypeSafe Jev (`IMAGE_CLASSIFY_LIMIT`, default 1000), after the crawl so the site gets one request at a time. Needs `JEV_API_KEY` in the clone's `.env`; without it the step does nothing. See `docs/images.md`.
4. Commits `data/` and pushes it, which is the backup.

Steps 2 and 3 each take the machine-wide site-fetch lock (see below) and wait up to `SITE_LOCK_WAIT_S` seconds (default 3600 in the nightly job) for it; if it stays taken, the night skips that step.

### One fetcher per machine (#285)

Only one process fetches from nykarlebyvyer.nu at a time on a machine. The crawl, `images:classify` and `images:describe-next` all take one lock file, `SITE_FETCH_LOCK` (default `~/.cache/tuttemuj/site-fetch.lock`, outside the clone because every worktree has its own `.cache`). It records the job, the clone's `.cache` folder, the time and, for crawl and classify, the process id.

- Crawl and classify hold it for their own run and give it back when they end (also on Ctrl-C). By hand they exit 75 at once when it is taken; set `SITE_LOCK_WAIT_S` to wait.
- Describe holds it from `images:describe-next` to `images:describe-save` (see `docs/images-describe.md`).
- A lock older than 3 hours, or whose process has died, is taken over.
- `pnpm --silent --filter @tuttemuj/crawler site-lock status [job]` shows it (exit 75 when another fetcher holds it); `site-lock release [job]` frees this clone's lock for that job. `job` is `crawl`, `images:classify` or `images:describe` (default).

The log is written to `.cache/nightly.log`.

To run the same job now, use `/crawl` in Claude Code (`.claude/skills/crawl/SKILL.md`), or run `launchctl kickstart gui/$(id -u)/tuttemuj.crawl`.

### Nightly extract and publish

A second job, `tuttemuj.extract`, runs at 04:00 (the crawl may still be running) and does what you would do by hand:

1. Runs the data skills headless with `claude -p`, on your Claude Code subscription (`ANTHROPIC_API_KEY` is unset for them), one pass after the other:
   - `/extract-pages` for `EXTRACT_COUNT` pages (default 500), in sessions of `EXTRACT_BATCH` pages (default 100) so no session runs out of context: new pages, changed pages, and pages that a lower-tier model analysed (`REDO_MODEL_FAMILIES` in `packages/schema/src/extraction-model.ts`, today Haiku and Sonnet), which are redone in full. A redo that loses more than half the facts is set aside on a todo list (`data/extract-review.jsonl`) and the old page kept (see `docs/extraction-versions.md`). Since version 2 the skill writes the v1 fields too, so a page is done in one pass. It stops at the first session that fails (e.g. a usage limit) or saves nothing. Other pages from before v1 are left to `/enrich-pages`.
   - `/enrich-pages` for `ENRICH_COUNT` pages (default 50): adds the v1 fields to pages already extracted, until that backlog is done. After that it finds no pages and costs almost nothing.
   - `/images-describe` (#132): `DESCRIBE_RUNS` runs (default 3) of `DESCRIBE_COUNT` images (default and max 10), so about 30 images a night. It fetches images, so it waits up to `DESCRIBE_WAIT` seconds (default 3600) for the site-fetch lock (held by the crawl, classify or another describe run: you by hand, an agent, any clone or worktree; see "One fetcher per machine" above) and skips if it stays taken. It stops at the first run that fails or saves nothing. Each run gets its own temporary image folder under `.cache`, deleted afterwards. The rows get their own commit, `data: describe N images`.
   - Set a count to `0` to skip that pass (`DESCRIBE_RUNS=0` for the describe pass). Each pass is stopped after `CLAUDE_TIME_LIMIT` seconds (default 5400, i.e. 90 minutes), so one bad run can't use your subscription all night.
2. Commits and pushes `data/` (image scenes first as `data: describe N images`, then `data: nightly extract <date>`, listing the passes that ran). Pages a pass saved are committed even if the pass was stopped or failed.
3. Runs `pnpm data:publish`: rebuilds the derived files, syncs to Supabase and embeds the new pages with Voyage.

To change the counts or the time limit, add them under `EnvironmentVariables` in `~/Library/LaunchAgents/tuttemuj.extract.plist` and reload the job, or set them when running the script by hand (`EXTRACT_COUNT=20 scripts/nightly-extract.sh`).

Every session runs with `CLAUDE_MODEL` (default `claude-opus-5-5`).

It needs the clone's `.env` (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `VOYAGE_API_KEY`) and Claude Code logged in on that machine. It refuses to run if there are changes outside `data/` or if it isn't on `main`. It can overlap with the crawl: it never commits `frontier.jsonl` or `runs.jsonl`, which the crawl owns. The log is `.cache/nightly-extract.log`. Run it now with `launchctl kickstart gui/$(id -u)/tuttemuj.extract`.

Both nightly scripts re-run themselves from a temporary copy before `git pull` (#132), so a pulled change to a script takes effect the next night and never mid-run.

Don't run `/extract-pages` by hand in the same clone at the same time. If you extract in another clone, pull first so you don't redo the same pages.

## Analysis (manual, with Claude Code)

The nightly job only fetches pages. You run the analysis yourself in Claude Code, which uses your subscription and needs no API key:

```
/extract-pages 20
```

The skill (`.claude/skills/extract-pages/SKILL.md`) works in three steps:

1. `extract:next` picks fetched pages that haven't been analysed, or whose content or `EXTRACTION_VERSION` has changed. Empty pages and menus (`pageType` `empty` or `menu`) are skipped on a version change. It writes their plain text to `.cache/extract/`. Large images appear in that text as numbered markers (`[bild 1: alt text]`), so a caption can be tied to its image. The text used for `contentHash` has no markers, so adding them changed no hash.
2. Claude writes one draft JSON per page.
3. `extract:save` validates each draft against the Effect schema, adds the hash, version and timestamp, and writes the result to `data/pages/<path>.json`.

Commit `data/pages/` afterwards. The next nightly run also pushes it.

### Adding the v1 fields to pages already analysed

`/enrich-pages <count>` (`.claude/skills/enrich-pages/SKILL.md`) adds `pageType`, person–place relations, place uses, name origin and image facts to pages that `/extract-pages` did before those fields existed, without redoing the page:

1. `pnpm --filter @tuttemuj/crawler enrich:next <count>` writes each page's text (with the people and places already on it, and `[bild n]` markers) to `.cache/enrich/`.
2. Claude writes one small draft JSON per page.
3. `pnpm --filter @tuttemuj/crawler enrich:save` checks each draft (names must match the page, image numbers must exist), merges it into `data/pages/<path>.json` and stamps the page with `enrichments`.

Versions: `docs/extraction-versions.md`.

Analysis needs the local `.cache/`, so run it on the machine that does the crawling (or in its clone).
