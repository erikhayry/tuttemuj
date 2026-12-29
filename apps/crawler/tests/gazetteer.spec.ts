import { expect, test } from "@playwright/test";
import { GazetteerEntry, PageExtraction } from "@tuttemuj/schema";
import { Schema } from "effect";
import { fixture } from "./cli.ts";
import { pageFile } from "./pages.ts";

/** The geocoder's shared town-centre point, which means "not really found". */
const CENTRE = { lat: 63.5217598, lng: 22.5303558 };
const fallbackNames = ["torget", "juthas", "tornskär", "kampen", "esplanaden"];

// The nkby-2018 sources, manual-places.json and ignored-places.json, cut down to a few names.
const SOURCES = {
  "data/sources/nkby-2018/geocoded-locales.json": [
    { name: "bankgatan", postcode: "66900", location: { lat: 63.5222, lng: 22.5351 } },
    { name: "bankgatan 25", postcode: "66900", location: { lat: 63.5218, lng: 22.5375 } },
    { name: "kyrkan", postcode: "", location: { lat: 63.5225, lng: 22.5261 } },
    { name: "torsön", postcode: "", location: { lat: 63.58, lng: 22.4 } },
    { name: "riksväg åtta", postcode: "66930", location: { lat: 62.23, lng: 21.5 } },
    ...fallbackNames.map((name) => ({ name, postcode: "", location: CENTRE })),
    { name: "gränden" },
  ],
  "data/sources/nkby-2018/locales.json": [
    { zipCode: "66900", localeNames: ["bankgatan", "storgatan"] },
  ],
  "data/sources/nkby-2018/areas.json": [
    { type: "island", localeNames: ["torsön", "tornskär"] },
    { type: "building", localeNames: ["kyrkan"] },
    { type: "area", localeNames: ["juthas"] },
  ],
  "data/sources/nkby-2018/postal-areas.json": ["socklot"],
  "data/sources/manual-places.json": [
    { name: "Riksväg åtta", kind: "street", alternateNames: ["riksåttan"], note: "Highway" },
    { name: "torget", location: { lat: 63.523, lng: 22.53 } },
    { name: "nytt ställe", kind: "landmark", location: { lat: 63.5, lng: 22.5 } },
    { name: "klockars i vexala", kind: "farm", note: "Farm in Vexala." },
  ],
  "data/sources/ignored-places.json": [{ name: "gränden", reason: "too-generic" }],
};

const stale = {
  lat: 63.4,
  lng: 22.4,
  match: "name",
  gazetteerName: "x",
  gazetteerKind: "other",
  source: "nkby-2018",
};
const PAGES = [
  pageFile("/sidor/a.htm", {
    places: [
      { name: "Häggbloms", address: "Bankgatan 25" },
      { name: "Nykarleby kyrka", alt: ["Kyrkan"] },
      { name: "Torget", kind: "landmark" },
      { name: "Tornskär", kind: "island", geo: stale },
      { name: "Storgatan", kind: "street" },
      { name: " Tors.ön  [holmen] ", kind: "island" },
    ],
  }),
  pageFile("/sidor/b.htm", {
    places: [
      { name: "Bankgatan", kind: "street" },
      { name: "Bankgatan", kind: "farm" },
      { name: "Torsön", kind: "island" },
      { name: "Tornskär", kind: "island" },
      { name: "Riksåttan", kind: "street" },
      { name: "Riksväg åtta", kind: "street" },
    ],
  }),
];

test("gazetteer:build, places:geocode and places:unlocated turn sources into located places", async () => {
  const fx = await fixture();
  try {
    for (const [file, value] of Object.entries(SOURCES)) await fx.write(file, value);
    for (const [file, page] of PAGES) await fx.write(file, page);

    await test.step("gazetteer:build classifies, corrects and sorts the names", async () => {
      const result = await fx.run("gazetteer-build");
      expect(result.code, result.stderr).toBe(0);
      const entries = await fx.read("data/gazetteer.json", Schema.Array(GazetteerEntry));
      const names = entries.map((e) => e.name);
      expect(new Set(names).size).toBe(names.length);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "sv")));
      const byName = new Map(entries.map((e) => [e.name, e]));
      const get = (name: string) => byName.get(name);

      // Kinds come from the areas, postcodes and house numbers.
      expect(get("torsön")?.kind).toBe("island");
      expect(get("kyrkan")).toMatchObject({
        kind: "building",
        location: { lat: 63.5225, lng: 22.5261 },
      });
      expect(get("bankgatan")).toMatchObject({ kind: "street", postcode: "66900" });
      expect(get("bankgatan 25")?.kind).toBe("address");
      expect(get("socklot")?.kind).toBe("village");
      expect(get("storgatan")).toMatchObject({ kind: "street", postcode: "66900" });
      expect(get("storgatan")?.missingLocation).toBeUndefined();
      // The shared fallback point and points outside the area are not trusted.
      expect(get("tornskär")).toMatchObject({ missingLocation: "geocoder-fallback" });
      expect(get("tornskär")?.location).toBeUndefined();
      expect(get("juthas")?.missingLocation).toBe("geocoder-fallback");
      // Manual corrections and additions; a manual entry that only adds aliases keeps the reason.
      expect(get("riksväg åtta")).toMatchObject({
        kind: "street",
        alternateNames: ["riksåttan"],
        note: "Highway",
        source: "nkby-2018",
        missingLocation: "outside-area",
      });
      expect(get("torget")).toMatchObject({
        location: { lat: 63.523, lng: 22.53 },
        source: "manual",
      });
      expect(get("torget")?.missingLocation).toBeUndefined();
      expect(get("nytt ställe")).toMatchObject({ kind: "landmark", source: "manual" });
      expect(get("klockars i vexala")).toMatchObject({
        kind: "farm",
        source: "manual",
        missingLocation: "added-by-hand",
      });
      // An ignored name without coordinates gets no entry.
      expect(get("gränden")).toBeUndefined();
    });

    await test.step("places:geocode locates page places against the gazetteer", async () => {
      const result = await fx.run("places-geocode");
      expect(result.code, result.stderr).toBe(0);
      const [a, b] = await Promise.all(PAGES.map(([file]) => fx.read(file, PageExtraction)));
      const geo = (page: typeof a, i: number) => page?.places[i]?.geo;
      // The address wins over the name; alternate names are tried too.
      expect(geo(a, 0)).toMatchObject({
        match: "address",
        gazetteerName: "bankgatan 25",
        lat: 63.5218,
      });
      expect(geo(a, 1)).toMatchObject({ match: "name", gazetteerName: "kyrkan" });
      expect(geo(a, 2)).toMatchObject({ gazetteerName: "torget", source: "manual" });
      // No trusted coordinates: no geo, and the stale geo is removed.
      expect(geo(a, 3)).toBeUndefined();
      expect(geo(a, 4)).toBeUndefined();
      expect(geo(b, 4)).toBeUndefined();
      // A street name only locates a place that is a street.
      expect(geo(b, 0)).toMatchObject({ gazetteerName: "bankgatan" });
      expect(geo(b, 1)).toBeUndefined();
      expect(geo(b, 2)).toMatchObject({ gazetteerName: "torsön" });
      // Names are compared lowercased, without dots, [brackets] and extra spaces.
      expect(geo(a, 5)).toMatchObject({ gazetteerName: "torsön" });
    });

    await test.step("places:unlocated ranks names without coordinates by extent, then pages", async () => {
      const result = await fx.run("places-unlocated", ["--json"]);
      expect(result.code, result.stderr).toBe(0);
      const rows = JSON.parse(result.stdout) as Array<{ name: string; pageCount: number }>;
      // Distinct pages, matched on name or alternate name; located names are left out.
      expect(rows.map((r) => [r.name, r.pageCount])).toEqual([
        ["riksväg åtta", 1],
        ["storgatan", 1],
        // An island is a wide place: last, even with the most pages (#412).
        ["tornskär", 2],
      ]);
    });
  } finally {
    await fx.close();
  }
});
