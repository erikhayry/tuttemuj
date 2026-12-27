import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { type FrontierEntry, SiteFetchLock } from "@tuttemuj/schema";
import { Schema } from "effect";
import { writeJsonl } from "../src/jsonl.ts";
import { fixture, url } from "./cli.ts";
import { ENTRY } from "./run-crawl.ts";
import { type Page, startSite } from "./site.ts";

const HOUR = 60 * 60 * 1000;
const page: Page = { kind: "page", text: "Hus", modified: "Mon, 01 Jun 2026 00:00:00 GMT" };

// One test for the feature (#285): the crawl, images:classify and images:describe-next share one
// machine-wide lock, so only one of them fetches from the site at a time. The lock file lives in
// the fixture folder (SITE_FETCH_LOCK), never in ~/.cache/tuttemuj.
test("only one process fetches from the site at a time", async () => {
  const site = await startSite(new Map([[ENTRY, page]]));
  const fx = await fixture();
  const lockPath = join(fx.dir, "site-fetch.lock");
  const pending: FrontierEntry = {
    url: url("/sidor/texter/hus/a.htm"),
    status: "pending",
    discoveredAt: new Date().toISOString(),
    attempts: 0,
  };
  const resetFrontier = () => writeJsonl(join(fx.dataDir, "frontier.jsonl"), [pending]);
  const env = { TEST_SITE_ORIGIN: site.origin, CRAWL_DELAY_MS: "1000", CRAWL_LIMIT: "2" };
  /** Another clone's lock, `ageMs` old. */
  const otherLock = (job: string, ageMs = 0, pid?: number) =>
    fx.writeText(
      "site-fetch.lock",
      `${JSON.stringify({
        owner: "/elsewhere/.cache",
        job,
        since: new Date(Date.now() - ageMs).toISOString(),
        ...(pid === undefined ? {} : { pid }),
      })}\n`,
    );
  const lockExists = () =>
    readFile(lockPath, "utf8").then(
      () => true,
      () => false,
    );
  // A live process of ours that is not the command under test, to stand in for a running crawl.
  const sleeper = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"]);

  try {
    await resetFrontier();

    // 1. Another clone's describe run holds the lock: the crawl, classify and status all see it.
    await otherLock("images:describe");
    const crawl = await fx.run("crawl", [], env);
    expect(crawl.code, crawl.stderr).toBe(75);
    expect(crawl.stderr).toContain("images:describe in /elsewhere/.cache");
    expect(site.take()).toEqual([]); // not one request
    const classify = await fx.run("images-classify", [], {
      ...env,
      JEV_API_KEY: "test-key-not-a-real-one",
    });
    expect(classify.code, classify.stderr).toBe(75);
    expect((await fx.run("site-lock", ["status", "crawl"])).code).toBe(75);
    // Another clone's release never removes it.
    await fx.run("site-lock", ["release", "images:describe"]);
    expect(await lockExists()).toBe(true);

    // 2. Waiting (SITE_LOCK_WAIT_S) gives up with 75 when the lock stays taken.
    const waited = await fx.run("crawl", [], { ...env, SITE_LOCK_WAIT_S: "1" });
    expect(waited.code, waited.stderr).toBe(75);
    expect(waited.stderr).toContain("Waiting");

    // 3. A live crawl (its process exists) holds the lock: describe-next stops before fetching.
    await otherLock("crawl", 0, sleeper.pid);
    const describe = await fx.run("images-describe-next", ["1", "--brief"], env);
    expect(describe.code, describe.stderr).toBe(75);
    expect((await fx.run("site-lock", ["status"])).code).toBe(75);

    // 4. A lock whose process has died is stale: the crawl takes over, runs and gives it back.
    sleeper.kill();
    await new Promise((r) => sleeper.once("exit", r));
    const afterDeath = await fx.run("crawl", [], env);
    expect(afterDeath.code, afterDeath.stderr).toBe(0);
    expect(afterDeath.stderr).toContain("taking over a stale site lock");
    expect(site.take().length).toBeGreaterThan(0);
    expect(await lockExists()).toBe(false);

    // 5. A lock older than 3 hours is stale too.
    await resetFrontier();
    await otherLock("images:describe", 4 * HOUR);
    expect((await fx.run("site-lock", ["status", "crawl"])).code).toBe(0);
    const afterStale = await fx.run("crawl", [], env);
    expect(afterStale.code, afterStale.stderr).toBe(0);
    expect(await lockExists()).toBe(false);
    site.take();

    // 6. Describe holds it across processes: this clone's release frees it, another job can't.
    await fx.writeText(
      "site-fetch.lock",
      `${JSON.stringify({ owner: fx.cacheDir, job: "images:describe", since: new Date().toISOString() })}\n`,
    );
    expect((await fx.run("site-lock", ["status", "crawl"])).code).toBe(75);
    expect((await fx.run("site-lock", ["status", "images:describe"])).code).toBe(0);
    await fx.run("site-lock", ["release", "crawl"]);
    expect(
      Schema.decodeUnknownSync(SiteFetchLock)(JSON.parse(await readFile(lockPath, "utf8"))).job,
    ).toBe("images:describe");
    await fx.run("site-lock", ["release", "images:describe"]);
    expect(await lockExists()).toBe(false);
  } finally {
    sleeper.kill();
    await site.close();
    await fx.close();
  }
});
