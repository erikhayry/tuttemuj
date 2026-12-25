import { expect, test } from "@playwright/test";
import type { PageGroup } from "@tuttemuj/schema";
import { EMBEDDING_MODEL } from "@tuttemuj/schema";
import { Schema } from "effect";
import { fakeVoyage } from "./fake-voyage.ts";
import {
  type Data,
  dataDir,
  emptyDatabase,
  loader,
  page,
  removeDir,
  rows,
  url,
} from "./support.ts";

// `embed` sends our summaries, events and comic pitches to Voyage and stores the vectors. Here Voyage
// is a fake server on localhost; the tests check what is sent and what lands in `embeddings`.

const KEY = "fake-voyage-key-for-the-tests";

const a = page("a", {
  comicCandidate: {
    potential: "high",
    pitch: "En berättelse.",
    reason: "r",
    characters: [],
    places: [],
  },
  events: [
    {
      title: "Bron byggs",
      date: { year: 1890, circa: true },
      description: "Tar två år.",
      people: [],
      places: [],
    },
    { title: "Bron byggs", people: [], places: [] },
  ],
});
// b is a's English copy, with an event of its own: neither is embedded.
const b = page("b", { events: [{ title: "Bron byggs", people: [], places: [] }] });
// Empty and navigation pages are left out; a short postcard and a page with facts are kept.
const navigation = [
  "Nästan tom sida med bara texten Meny1.",
  "Ramsida för avsnittet om hädangångna hus.",
  "En innehållsförteckning över tjära i Nykarleby.",
  "Faktasidan för Karhumäki-kort 4253. Sidan har ingen egen text utöver rubriken.",
].map((summary, i) => page(`nav${i}`, { summary }));
const postcard = page("postcard", { summary: "Ett kort från Nykarleby 1905 med en stämpel." });
const menu = page("menu", {
  summary: "Meny över torget.",
  places: [{ name: "Torget", kind: "district", alternateNames: [] }],
});
const groups: PageGroup[] = [
  {
    primary: url("a"),
    duplicates: [{ url: url("b"), kind: "english", evidence: ["same-images"] }],
  },
];
const data: Data = { pages: [a, b, ...navigation, postcard, menu], places: [], groups };

const Embedding = Schema.Struct({
  kind: Schema.String,
  ref: Schema.String,
  page_url: Schema.String,
  model: Schema.String,
});
const embedded = async () =>
  (await rows("embeddings", Embedding, ["kind", "ref"])).map((e) => `${e.kind} ${e.ref}`);

test.describe("embed", () => {
  let dir: string;
  let voyage: Awaited<ReturnType<typeof fakeVoyage>>;
  const embed = (folder: string) =>
    loader("embed", folder, { VOYAGE_URL: voyage.url, VOYAGE_API_KEY: KEY });

  test.beforeAll(async () => {
    voyage = await fakeVoyage();
    await emptyDatabase();
    dir = await dataDir(data);
    // Embeddings point at pages, so the pages are synced first.
    await loader("sync", dir);
    await embed(dir);
  });
  test.afterAll(async () => {
    await voyage.close();
    await removeDir(dir);
  });

  test("embeds page summaries, comic pitches and events, with their page title and year", async () => {
    expect(await embedded()).toEqual([
      `comic ${url("a")}`,
      `event ${url("a")}#0`,
      `event ${url("a")}#1`,
      `page ${url("a")}`,
      `page ${url("menu")}`,
      `page ${url("postcard")}`,
    ]);
    expect(voyage.texts()).toEqual(
      expect.arrayContaining([
        "Titel a\nSammanfattning a",
        "Titel a\nEn berättelse.",
        "Titel a: Bron byggs (ca 1890). Tar två år.",
        "Titel a: Bron byggs",
      ]),
    );
    expect(
      (await rows("embeddings", Embedding, ["ref"])).every((e) => e.model === EMBEDDING_MODEL),
    ).toBe(true);
    expect(voyage.requests.every((r) => r.input_type === "document")).toBe(true);
    expect(voyage.requests.every((r) => r.authorization === `Bearer ${KEY}`)).toBe(true);
  });

  test("sends nothing for duplicates and navigation pages", () => {
    const sent = voyage.texts().join("\n");
    expect(sent).not.toContain("Titel b");
    expect(sent).not.toContain("Titel nav");
  });

  test("a second run sends nothing when nothing changed", async () => {
    const before = voyage.requests.length;
    await embed(dir);
    expect(voyage.requests.length).toBe(before);
  });

  test("embeds changed text again and drops what is gone", async () => {
    const changed = { ...a, summary: "Ny sammanfattning" };
    const next = await dataDir({ ...data, pages: [changed, b, ...navigation, menu] });
    try {
      const before = voyage.texts().length;
      await embed(next);
      expect(voyage.texts().slice(before)).toEqual(["Titel a\nNy sammanfattning"]);
      expect(await embedded()).not.toContain(`page ${url("postcard")}`);
      expect(await embedded()).toContain(`page ${url("a")}`);
    } finally {
      await removeDir(next);
    }
  });
});
