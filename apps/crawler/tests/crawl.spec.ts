import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { CrawlRun, FrontierEntry, SOURCE_ORIGIN, type SourceUrl } from "@tuttemuj/schema";
import { readJsonl, writeJsonl } from "../src/jsonl.ts";
import { type Page, startSite } from "./site.ts";

const DIR = "/sidor/texter/hus";
const ENTRY = "/sidor/nyheter/nyinfort.htm";
const url = (path: string): SourceUrl => `${SOURCE_ORIGIN}${path}`;
const same = `${DIR}/same.htm`;
const changed = `${DIR}/changed.htm`;
const missing = `${DIR}/missing.htm`;
const broken = `${DIR}/broken.htm`;
const added = `${DIR}/added.htm`;
/** A pending page that always fails, and one from a section the crawler skips. */
const dead = `${DIR}/dead.htm`;
const archive = "/sidor/nyheter/old2502.html";

const MONDAY = "Mon, 01 Jun 2026 00:00:00 GMT";
const TUESDAY = "Tue, 02 Jun 2026 00:00:00 GMT";
const page = (text: string, links: string[] = [], modified = MONDAY): Page => ({
  kind: "page",
  text,
  links: links.map(url),
  modified,
});

// One test for the whole feature: each night builds on the files the night before wrote.
test("nightly crawl and refresh keep the frontier and cache up to date", async () => {
  const pages = new Map<string, Page>([
    [ENTRY, page("Nytt", [same, changed, missing, broken])],
    [same, page("Hus A")],
    [changed, page("Hus B")],
    [missing, page("Hus C")],
    [broken, page("Hus D")],
    [dead, { kind: "broken" }],
  ]);
  const site = await startSite(pages);
  const dir = await mkdtemp(join(tmpdir(), "crawl-e2e-"));
  const frontierPath = join(dir, "frontier.jsonl");
  const seed = (path: string): FrontierEntry => ({
    url: url(path),
    status: "pending",
    discoveredAt: new Date().toISOString(),
    attempts: 0,
  });
  await writeJsonl(frontierPath, [seed(dead), seed(archive)]);

  /** Run the crawl command, as the nightly job does, and read back what it wrote. */
  const night = async () => {
    await promisify(execFile)(
      process.execPath,
      ["--import", "tsx", "--import", "./tests/local-fetch.ts", "src/cli/crawl.ts"],
      {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        env: {
          PATH: process.env.PATH,
          TEST_SITE_ORIGIN: site.origin,
          DATA_DIR: dir,
          CACHE_DIR: join(dir, "cache"),
          CRAWL_DELAY_MS: "1000", // the shortest pause the config allows
          CRAWL_MAX_ATTEMPTS: "2",
        },
      },
    );
    const entries = await readJsonl(frontierPath, FrontierEntry);
    const byUrl = new Map(entries.map((e) => [e.url, e]));
    const requests = site.take();
    expect(requests.every((r) => r.userAgent.startsWith("TuttemujBot/"))).toBe(true);
    return {
      entry: (path: string) => byUrl.get(url(path)),
      status: Object.fromEntries(requests.map((r) => [r.path, r.status])),
      run: (await readJsonl(join(dir, "runs.jsonl"), CrawlRun)).at(-1),
    };
  };
  const cached = (path: string) => readFile(join(dir, "cache", "pages", path), "utf8");

  try {
    const first = await test.step("new pages are found, fetched and cached", async () => {
      const first = await night();
      expect(first.run).toMatchObject({ fetched: 4, failed: 1, discovered: 4, checked: 0 });
      for (const path of [same, changed, missing, broken]) {
        expect(first.entry(path)).toMatchObject({ status: "fetched", lastModified: MONDAY });
      }
      expect(await cached(same)).toContain("Hus A");
      expect(first.entry(dead)).toMatchObject({ status: "pending", attempts: 1 });
      expect(first.entry(archive)).toMatchObject({ status: "pending", attempts: 0 });
      expect(await readFile(frontierPath, "utf8")).not.toContain("Hus A");
      return first;
    });

    pages.set(changed, page("Hus B, ombyggt", [added], TUESDAY));
    pages.set(added, page("Hus E"));
    pages.set(missing, { kind: "missing" });
    pages.set(broken, { kind: "broken" });

    await test.step("304, changed, first miss and 500", async () => {
      const second = await night();
      expect(second.status).toMatchObject({
        [same]: 304,
        [changed]: 200,
        [missing]: 302,
        [broken]: 500,
      });
      expect(second.run).toMatchObject({ checked: 4, changed: 1, gone: 0 });
      // The failing pending page is given up after CRAWL_MAX_ATTEMPTS.
      expect(second.entry(dead)).toMatchObject({ status: "failed", attempts: 2 });

      expect(second.entry(same)?.contentHash).toBe(first.entry(same)?.contentHash);
      expect(second.entry(changed)?.contentHash).not.toBe(first.entry(changed)?.contentHash);
      expect(second.entry(changed)?.lastModified).toBe(TUESDAY);
      expect(await cached(changed)).toContain("ombyggt");
      expect(second.entry(added)).toMatchObject({ status: "pending", attempts: 0 });

      expect(second.entry(missing)).toMatchObject({ status: "fetched" });
      expect(second.entry(missing)?.missingSince).toBeDefined();
      expect(second.entry(broken)).toMatchObject({
        status: "fetched",
        error: "HTTP 500",
        contentHash: first.entry(broken)?.contentHash,
      });
    });

    // A second miss counts only 12 h later: move the first one a day back instead of waiting.
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const entries = await readJsonl(frontierPath, FrontierEntry);
    await writeJsonl(
      frontierPath,
      entries.map((e) => (e.missingSince ? { ...e, missingSince: yesterday } : e)),
    );

    await test.step("missing twice is gone, and the new link is crawled", async () => {
      const third = await night();
      expect(third.entry(missing)).toMatchObject({ status: "gone" });
      expect(third.run).toMatchObject({ fetched: 1, gone: 1 });
      expect(third.entry(added)).toMatchObject({ status: "fetched" });
      expect(third.entry(broken)).toMatchObject({ status: "fetched" });
      expect(third.status).not.toHaveProperty([dead]);
      // Gone pages keep their cached copy.
      expect(await cached(missing)).toContain("Hus C");
    });
  } finally {
    await site.close();
    await rm(dir, { recursive: true, force: true });
  }
});
