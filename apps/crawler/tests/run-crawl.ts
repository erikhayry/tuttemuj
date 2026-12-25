import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect } from "@playwright/test";
import { CrawlRun, FrontierEntry, SOURCE_ORIGIN, type SourceUrl } from "@tuttemuj/schema";
import { readJsonl, writeJsonl } from "../src/jsonl.ts";
import { type Page, startSite } from "./site.ts";

export const ENTRY = "/sidor/nyheter/nyinfort.htm";
export const url = (path: string): SourceUrl => `${SOURCE_ORIGIN}${path}`;

/** A local site plus a temporary data folder whose frontier holds `pending` pages. */
export async function setup(pages: Map<string, Page>, pending: string[]) {
  const site = await startSite(pages);
  const dir = await mkdtemp(join(tmpdir(), "crawl-e2e-"));
  const frontierPath = join(dir, "frontier.jsonl");
  await writeJsonl(
    frontierPath,
    pending.map(
      (path): FrontierEntry => ({
        url: url(path),
        status: "pending",
        discoveredAt: new Date().toISOString(),
        attempts: 0,
      }),
    ),
  );

  /** Run the crawl command, as the nightly job does, and read back what it wrote. */
  const night = async (env: Record<string, string> = {}) => {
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
          ...env,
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

  return {
    dir,
    frontierPath,
    night,
    cached: (path: string) => readFile(join(dir, "cache", "pages", path), "utf8"),
    close: async () => {
      await site.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
