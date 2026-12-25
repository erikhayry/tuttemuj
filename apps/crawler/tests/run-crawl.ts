import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { CrawlRun, FrontierEntry } from "@tuttemuj/schema";
import { readJsonl, writeJsonl } from "../src/jsonl.ts";
import { fixture, url } from "./cli.ts";
import { type Page, startSite } from "./site.ts";

export { url };
export const ENTRY = "/sidor/nyheter/nyinfort.htm";

/** A local site plus a fixture folder whose frontier holds `pending` pages. */
export async function setup(pages: Map<string, Page>, pending: string[]) {
  const site = await startSite(pages);
  const fx = await fixture();
  const frontierPath = join(fx.dataDir, "frontier.jsonl");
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
    const result = await fx.run("crawl", [], {
      TEST_SITE_ORIGIN: site.origin,
      CRAWL_DELAY_MS: "1000", // the shortest pause the config allows
      CRAWL_MAX_ATTEMPTS: "2",
      ...env,
    });
    expect(result.code, result.stderr).toBe(0);
    const entries = await readJsonl(frontierPath, FrontierEntry);
    const byUrl = new Map(entries.map((e) => [e.url, e]));
    const requests = site.take();
    expect(requests.every((r) => r.userAgent.startsWith("TuttemujBot/"))).toBe(true);
    return {
      entry: (path: string) => byUrl.get(url(path)),
      urls: () => [...byUrl.keys()],
      status: Object.fromEntries(requests.map((r) => [r.path, r.status])),
      run: (await readJsonl(join(fx.dataDir, "runs.jsonl"), CrawlRun)).at(-1),
    };
  };

  return {
    frontierPath,
    night,
    cached: (path: string) => readFile(join(fx.cacheDir, "pages", path), "utf8"),
    close: async () => {
      await site.close();
      await fx.close();
    },
  };
}
