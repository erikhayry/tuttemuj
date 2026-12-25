import { expect, test } from "@playwright/test";
import type { PageGroup, PersonMention } from "@tuttemuj/schema";
import { Schema } from "effect";
import { EventRow, PagePersonRow } from "../src/rows.ts";
import {
  type Data,
  dataDir,
  db,
  emptyDatabase,
  loader,
  page,
  place,
  removeDir,
  rows,
  url,
} from "./support.ts";

// `sync` loads a data folder into the database. These tests sync a few pages and read the tables back.

const person = (name: string, extra: Partial<PersonMention> = {}): PersonMention => ({
  name,
  alternateNames: [],
  roles: [],
  ...extra,
});

const a = page("a", {
  places: [{ name: "Stora bron", kind: "landmark", alternateNames: ["Storbron"] }],
  people: [person("Lars Pensar", { birthYear: 1850, roles: ["rådman"] }), person("Anna")],
  events: [
    {
      title: "Bron byggs",
      date: { year: 1890, endYear: 1892, circa: true },
      description: "Bygget tar två år.",
      people: ["Anna"],
      places: ["Stora bron"],
    },
    { title: "Utan datum", people: [], places: [] },
    { title: "Okänd plats", people: [], places: ["Någonstans"] },
  ],
});
// b is the English copy of a. c names Anna twice; its group's primary was never analysed.
const b = page("b", { people: [person("Lars Pensar")] });
const c = page("c", {
  people: [
    person("Anna", { roles: ["lärare"] }),
    person("Anna", { deathYear: 1900, roles: ["gift"] }),
  ],
});
const groups: PageGroup[] = [
  {
    primary: url("a"),
    duplicates: [
      { url: url("b"), kind: "english", evidence: ["same-images"] },
      { url: url("not-analysed"), kind: "variant", evidence: ["same-images"] },
    ],
  },
  {
    primary: url("not-analysed"),
    duplicates: [{ url: url("c"), kind: "variant", evidence: ["same-images"] }],
  },
];
const storbron = place("storbron", [url("a"), url("gone")], {
  aliases: ["stora bron"],
  location: { lat: 63.5, lng: 22.5 },
});
const data: Data = { pages: [a, b, c], places: [storbron, place("x", [url("a")])], groups };

const Page = Schema.Struct({
  source_url: Schema.String,
  duplicate_of: Schema.NullOr(Schema.String),
});
const PagePlace = Schema.Struct({ page_url: Schema.String, place_id: Schema.String });
const EventPlace = Schema.Struct({ event_id: Schema.String, place_id: Schema.String });
const Place = Schema.Struct({ id: Schema.String, location: Schema.NullOr(Schema.Unknown) });

test.describe("sync", () => {
  let dir: string;
  test.beforeAll(async () => {
    await emptyDatabase();
    dir = await dataDir(data);
    await loader("sync", dir);
  });
  test.afterAll(() => removeDir(dir));

  test("links duplicates to an analysed primary and ignores the rest", async () => {
    expect(await rows("pages", Page, ["source_url"])).toEqual([
      { source_url: url("a"), duplicate_of: null },
      { source_url: url("b"), duplicate_of: url("a") },
      { source_url: url("c"), duplicate_of: null },
    ]);
  });

  test("links places only to analysed pages and writes their locations", async () => {
    expect(await rows("page_places", PagePlace, ["place_id"])).toEqual([
      { page_url: url("a"), place_id: "storbron" },
      { page_url: url("a"), place_id: "x" },
    ]);
    const places = await rows("places", Place, ["id"]);
    expect(places.map((p) => [p.id, p.location !== null])).toEqual([
      ["storbron", true],
      ["x", false],
    ]);
    // The location reads back as the same point, longitude and latitude the right way round.
    const { data: near, error } = await db.rpc("nearby_places", {
      in_lat: 63.5,
      in_lng: 22.5,
      in_radius_m: 10,
    });
    expect(error).toBeNull();
    expect(near).toEqual([expect.objectContaining({ id: "storbron", lat: 63.5, lng: 22.5 })]);
  });

  test("stores events with their date, span and our description, dated or not", async () => {
    const events = await rows("events", EventRow, ["id"]);
    expect(events).toEqual([
      {
        id: `${url("a")}#0`,
        page_url: url("a"),
        title: "Bron byggs",
        year: 1890,
        month: null,
        day: null,
        end_year: 1892,
        circa: true,
        description: "Bygget tar två år.",
        people: ["Anna"],
      },
      expect.objectContaining({ id: `${url("a")}#1`, year: null, end_year: null, circa: false }),
      expect.objectContaining({ id: `${url("a")}#2`, title: "Okänd plats" }),
    ]);
  });

  test("links an event to the place its page names, by any of the place's names", async () => {
    expect(await rows("event_places", EventPlace, ["event_id"])).toEqual([
      { event_id: `${url("a")}#0`, place_id: "storbron" },
    ]);
  });

  test("writes one person row per page with only what the page states", async () => {
    const people = await rows("page_people", PagePersonRow, ["page_url", "name"]);
    expect(people).toEqual([
      expect.objectContaining({ page_url: url("a"), name: "Anna", birth_year: null, roles: [] }),
      {
        page_url: url("a"),
        name: "Lars Pensar",
        alternate_names: [],
        birth_year: 1850,
        death_year: null,
        roles: ["rådman"],
        description: null,
      },
      expect.objectContaining({ page_url: url("b"), name: "Lars Pensar", birth_year: null }),
      // A name written twice on one page is one row with both facts.
      expect.objectContaining({
        page_url: url("c"),
        name: "Anna",
        death_year: 1900,
        roles: ["lärare", "gift"],
      }),
    ]);
  });

  test("a second sync removes what left the data folder", async () => {
    const smaller = await dataDir({ ...data, pages: [a, b], places: [storbron] });
    try {
      await loader("sync", smaller);
      expect((await rows("pages", Page, ["source_url"])).map((p) => p.source_url)).toEqual([
        url("a"),
        url("b"),
      ]);
      expect((await rows("places", Place, ["id"])).map((p) => p.id)).toEqual(["storbron"]);
      expect(
        (await rows("page_people", PagePersonRow, ["page_url"])).map((p) => p.page_url),
      ).not.toContain(url("c"));
    } finally {
      await removeDir(smaller);
    }
  });
});
