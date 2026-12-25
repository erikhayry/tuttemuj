import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { type FrontierEntry, PageGroup, PlaceEntity, PlaceReview } from "@tuttemuj/schema";
import { Schema } from "effect";
import { writeJsonl } from "../src/jsonl.ts";
import { fixture, url } from "./cli.ts";
import { pageFile } from "./pages.ts";

const P1 = { lat: 63.52, lng: 22.52 };
const P2 = { lat: 63.53, lng: 22.53 };
const P3 = { lat: 63.54, lng: 22.54 };

const GAZETTEER = [
  { name: "storbron", alternateNames: ["gamla storbron"], location: P1 },
  { name: "gamla storbron" },
  { name: "seminariet" },
  { name: "nykarleby seminarium", location: P2 },
  { name: "brostugan", location: P3 },
  { name: "brostuguberget", location: P3 },
  { name: "bankgatan", kind: "street" },
  { name: "norra torggatan", kind: "street" },
  { name: "ahlnäs", kind: "street" },
  { name: "ingen" },
].map((e) => ({ kind: "building", source: "manual", ...e }));

const PAGES = [
  pageFile("/a.htm", {
    places: [
      { name: "Gamla storbron" },
      { name: "Seminariet" },
      { name: "Brostugan" },
      { name: "Brostuguberget" },
      { name: "Bankgatan", alt: ["Norra torggatan"], kind: "street" },
      { name: "Ahlnäs", kind: "farm" },
      { name: "Kuddnäs" },
      { name: "Kuddnas" },
    ],
  }),
  pageFile("/b.htm", {
    places: [
      { name: "Storbron" },
      { name: "Seminariet" },
      { name: "kuddnäs" },
      { name: "Brunnen vid Klockstapeln" },
      { name: "§§" },
    ],
  }),
  pageFile("/c.htm", { places: [{ name: "Nykarleby seminarium" }] }),
];

test("entities:build merges gazetteer names and page mentions into places", async () => {
  const fx = await fixture();
  const sources = async (merges: unknown) => {
    await fx.write("data/sources/place-merges.json", merges);
    await fx.write("data/sources/generic-place-names.json", []);
    await fx.write("data/sources/place-exclusions.json", []);
  };
  try {
    await fx.write("data/gazetteer.json", GAZETTEER);
    for (const [file, page] of PAGES) await fx.write(file, page);
    await sources([{ names: ["seminariet", "nykarleby seminarium"] }]);

    const result = await fx.run("entities-build");
    expect(result.code, result.stderr).toBe(0);
    const entities = await fx.read("data/entities/places.json", Schema.Array(PlaceEntity));
    const review = await fx.read("data/entities/places-review.json", Schema.Array(PlaceReview));
    const byId = new Map(entities.map((e) => [e.id, e]));
    const pages = (id: string) => byId.get(id)?.pages.length;

    // An entry that lists another entry's name as an alternate is the same place.
    expect(byId.get("storbron")).toMatchObject({
      location: P1,
      gazetteerNames: ["gamla storbron", "storbron"],
    });
    expect(pages("storbron")).toBe(2);
    expect(byId.has("gamla-storbron")).toBe(false);
    // Hand-confirmed merges take the most mentioned name as canonical.
    expect(byId.get("seminariet")).toMatchObject({ location: P2 });
    expect(pages("seminariet")).toBe(3);
    expect(byId.has("nykarleby-seminarium")).toBe(false);
    // Places on the same point stay apart, and are reported.
    expect(pages("brostugan")).toBe(1);
    expect(pages("brostuguberget")).toBe(1);
    expect(review).toContainEqual(
      expect.objectContaining({ reason: "same-coordinates", ids: ["brostugan", "brostuguberget"] }),
    );
    // A mention whose names match two places counts for both, and is reported.
    expect([pages("bankgatan"), pages("norra-torggatan")]).toEqual([1, 1]);
    expect(review).toContainEqual(expect.objectContaining({ reason: "mention-matches-several" }));
    // A street name does not match a farm: the farm becomes a page-only place.
    expect(byId.get("ahlnas")).toMatchObject({ gazetteerNames: [] });
    // Unmatched mentions are page-only places; a clashing slug gets a suffix.
    expect([pages("kuddnas"), pages("kuddnas-2")]).toEqual([1, 2]);
    // Slugs drop diacritics and punctuation; a name with no letters is "place".
    expect(byId.has("brunnen-vid-klockstapeln")).toBe(true);
    expect(byId.has("place")).toBe(true);
    // Gazetteer names no page mentions are left out.
    expect(byId.has("ingen")).toBe(false);

    await test.step("a merge naming something not in the gazetteer stops the build", async () => {
      await sources([{ names: ["seminariet", "nope"] }]);
      const failed = await fx.run("entities-build");
      expect(failed.code).not.toBe(0);
      expect(failed.stderr).toContain("nope");
    });
  } finally {
    await fx.close();
  }
});

test("page-groups:build groups English twins and size variants, and nothing else", async () => {
  const fx = await fixture();
  /** A fetched page with these images, and (if `title`) a saved page file with `facts` places. */
  const pages: Array<[string, string[], string?, number?]> = [
    ["/sidor/karta/kyrkae.htm", ["a.jpg"], "Kyrkan – Sankta Birgitta kyrka", 5],
    ["/sidor/karta/kyrkan.htm", ["a.jpg"], "Kyrkan", 1],
    ["/sidor/kortindi/VB/vbar019j.htm", ["x.jpg"], "Vy", 1],
    ["/sidor/kortindi/VB/VBAR019S.HTM", ["x.jpg"], "Vy 1902", 3],
    // A sequence that only shares a title.
    ["/sidor/texter/andrasjon1.html", ["s1.jpg"], "Andra sjöns historia"],
    ["/sidor/texter/andrasjon2.html", ["s2.jpg"], "Andra sjöns historia"],
    ["/sidor/texter/andrasjon3.html", [], "Andra sjöns historia"],
    // One photo shared across folders.
    ["/sidor/46/23espen.html", ["p.jpg"]],
    ["/sidor/texter/prosa/parkesp13.html", ["p.jpg"]],
    ["/sidor/english/e_finla.htm", ["f.jpg"]],
    ["/sidor/nykarleb/finland.htm", ["f.jpg"]],
    // An English page whose image is on two unrelated Swedish pages.
    ["/sidor/english/e_lito.htm", ["i.jpg"]],
    ["/sidor/nykarleb/a.htm", ["i.jpg"]],
    ["/sidor/other/b.htm", ["i.jpg"]],
  ];
  try {
    await writeJsonl(
      join(fx.dataDir, "frontier.jsonl"),
      pages.map(
        ([path, images]): FrontierEntry => ({
          url: url(path),
          status: "fetched",
          discoveredAt: "2026-11-01T00:00:00.000Z",
          attempts: 1,
          images: images.map((name) => ({ url: url(`/bilder/${name}`), width: 400, height: 300 })),
        }),
      ),
    );
    for (const [path, , title, facts = 0] of pages) {
      if (!title) continue;
      const places = Array.from({ length: facts }, (_, i) => ({ name: `Plats ${i}` }));
      const [file, page] = pageFile(path, { title, places });
      await fx.write(file, page);
    }

    const result = await fx.run("page-groups-build");
    expect(result.code, result.stderr).toBe(0);
    const groups = await fx.read("data/entities/page-groups.json", Schema.Array(PageGroup));
    expect(groups).toHaveLength(3);
    expect(groups).toContainEqual({
      // The Swedish page is primary even though its twin has more facts.
      primary: url("/sidor/karta/kyrkan.htm"),
      duplicates: [
        {
          url: url("/sidor/karta/kyrkae.htm"),
          kind: "english",
          evidence: ["similar-filename", "same-images", "same-title"],
        },
      ],
    });
    expect(groups).toContainEqual({
      // Size variants: the page with more facts is primary.
      primary: url("/sidor/kortindi/VB/VBAR019S.HTM"),
      duplicates: [expect.objectContaining({ kind: "variant" })],
    });
    expect(groups).toContainEqual({
      primary: url("/sidor/nykarleb/finland.htm"),
      duplicates: [
        {
          url: url("/sidor/english/e_finla.htm"),
          kind: "english",
          evidence: ["english-section", "same-images"],
        },
      ],
    });
  } finally {
    await fx.close();
  }
});
