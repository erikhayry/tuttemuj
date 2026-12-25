import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  ENRICH_VERSION,
  EXTRACTION_VERSION,
  ExtractionTask,
  type FrontierEntry,
  PageExtraction,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { writeJsonl } from "../src/jsonl.ts";
import { fixture, url } from "./cli.ts";
import { pageFile } from "./pages.ts";

const PATH = "/sidor/texter/hus/a.htm";
const URL_A = url(PATH);
const SAVED = "data/pages/sidor/texter/hus/a.json";

test("extract:next hands out changed pages and extract:save validates and stamps drafts", async () => {
  const fx = await fixture();
  const frontier = (contentHash: string) =>
    writeJsonl(join(fx.dataDir, "frontier.jsonl"), [
      {
        url: URL_A,
        status: "fetched",
        discoveredAt: "2026-11-01T00:00:00.000Z",
        attempts: 1,
        contentHash,
      } satisfies FrontierEntry,
    ]);
  const next = async () => {
    expect((await fx.run("extract-next", ["5"])).code).toBe(0);
    return fx.read("cache/extract/batch.json", Schema.Array(ExtractionTask));
  };
  const save = () => fx.run("extract-save");
  const draft = (value: unknown) => fx.write("cache/extract/drafts/sidor/texter/hus/a.json", value);
  const valid = {
    sourceUrl: URL_A,
    title: "Hus A",
    summary: "Gården uppfördes 1850.",
    model: "claude-opus-5-5",
    comicCandidate: null,
    pageType: "article",
    relations: [],
    images: [],
    events: [{ title: "Gården står", date: { year: 1850, endYear: 1971 }, people: ["Anders"] }],
  };

  try {
    await frontier("h1");
    // The crawl's cached copy of the page (never committed: `.cache/` is gitignored).
    await fx.writeText(
      `cache/pages${PATH}`,
      "<title>Hus A</title><body>Gården byggdes 1850 av Anders.</body>",
    );

    const [task] = await test.step("the page's text and the draft schema are written", async () => {
      const tasks = await next();
      expect(tasks).toHaveLength(1);
      expect(tasks[0]).toMatchObject({ sourceUrl: URL_A, contentHash: "h1" });
      expect(await readFile(tasks[0]?.textPath ?? "", "utf8")).toContain("Gården byggdes 1850");
      const schema = JSON.parse(await readFile(fx.path("cache/extract/draft.schema.json"), "utf8"));
      expect(schema).toHaveProperty("properties.summary");
      return tasks;
    });
    expect(task?.draftPath).toBe(fx.path("cache/extract/drafts/sidor/texter/hus/a.json"));

    await test.step("an invalid draft is reported and nothing is saved", async () => {
      await draft({ sourceUrl: URL_A, title: "x" });
      const result = await save();
      expect(result.code).toBe(1);
      expect(result.stdout).toMatch(/summary/);
      await expect(readFile(fx.path(SAVED))).rejects.toThrow();
    });

    await test.step("a span must end after it starts", async () => {
      const span = { title: "Gården står", date: { year: 1873, endYear: 1873 } };
      await draft({ ...valid, events: [span] });
      const result = await save();
      expect(result.code).toBe(1);
      expect(result.stdout).toContain("endYear must be after year");
    });

    await test.step("a valid draft is saved with hash and version", async () => {
      await draft(valid);
      const result = await save();
      expect(result.code, result.stdout).toBe(0);
      expect(await fx.read(SAVED, PageExtraction)).toMatchObject({
        sourceUrl: URL_A,
        contentHash: "h1",
        extractionVersion: EXTRACTION_VERSION,
        events: [{ date: { year: 1850, endYear: 1971 } }],
      });
    });

    await test.step("an unchanged page is not handed out again; a changed one is", async () => {
      expect(await next()).toHaveLength(0);
      await frontier("h2");
      expect(await next()).toHaveLength(1);
    });
  } finally {
    await fx.close();
  }
});

test("dates:backfill sets endYear only where the wording states a span", async () => {
  const fx = await fixture();
  // [year, wording, endYear expected or undefined]
  const cases: Array<[number, string | undefined, number | undefined]> = [
    [1873, "1873-1971", 1971],
    [1876, "1876–1910", 1910],
    [1941, "uppgjord 1941–42", 1942],
    [1925, "in 1925-26", 1926],
    [1998, "1998–02", 2002],
    [1830, "på 1830-talet", 1839],
    [1830, "1830-talet", 1839],
    [1800, "1800-talet", 1899],
    [1970, "i början på 1970-talet", undefined],
    [1835, "från mitten av 1830-talet", undefined],
    [1920, "sedan 1920-talet", undefined],
    [1971, "1873-1971", undefined],
    [1873, "1873", undefined],
    [1873, undefined, undefined],
    [1835, "1830-talet", undefined],
  ];
  const events = cases.map(([year, text], i) => ({
    title: `Händelse ${i}`,
    date: { year, ...(text ? { text } : {}) },
  }));
  // A span the analyst already set is kept.
  events.push({ title: "Satt", date: { year: 1900, text: "1900-1910", endYear: 1905 } as never });
  const [file, page] = pageFile(PATH, { events });

  try {
    await fx.write(file, page);
    const result = await fx.run("dates-backfill");
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toContain("Set endYear on 8 dates on 1 pages.");
    const saved = await fx.read(file, PageExtraction);
    expect(saved.events.map((e) => e.date?.endYear)).toEqual([...cases.map((c) => c[2]), 1905]);
  } finally {
    await fx.close();
  }
});

test("each data skill's version matches its schema constant and is documented", async () => {
  const root = new URL("../../../", import.meta.url);
  const read = (path: string) => readFile(new URL(path, root), "utf8");
  /** The `version:` line in the skill's frontmatter (the block between the first two `---` lines). */
  const skillVersion = async (name: string) => {
    const markdown = await read(`.claude/skills/${name}/SKILL.md`);
    const frontmatter = /^---\n([\s\S]*?)\n---/.exec(markdown)?.[1] ?? "";
    return Number(/^version:\s*(\d+)\s*$/m.exec(frontmatter)?.[1]);
  };
  expect(await skillVersion("extract-pages")).toBe(EXTRACTION_VERSION);
  expect(await skillVersion("enrich-pages")).toBe(ENRICH_VERSION);
  const doc = await read("docs/extraction-versions.md");
  expect(doc).toContain(`### ${EXTRACTION_VERSION}`);
  expect(doc).toContain(`### enrich ${ENRICH_VERSION}`);
});
