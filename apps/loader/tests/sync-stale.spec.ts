import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { expect, test } from "@playwright/test";
import { Schema } from "effect";
import {
  type Data,
  dataDir,
  emptyDatabase,
  loader,
  page,
  place,
  removeDir,
  rows,
  url,
} from "./support.ts";

// Stale links are deleted many per request. Here there are far more than one request holds, in every
// link table, and names full of the characters a filter in a URL could trip over.

const names = Array.from({ length: 120 }, (_, i) => `s${String(i).padStart(3, "0")}`);
const awkward = 'Anna "Nanna" Berg, änkan (f. Ek) \\ & co.';
const kept = "Anna";

/** The data before (`full`) and after half of every page's links were taken away. */
const data = (full: boolean): Data => ({
  pages: names.map((n) =>
    page(n, {
      places: ["p1", "p2"].map((name) => ({ name, kind: "landmark", alternateNames: [] })),
      people: (full ? [kept, awkward] : [kept]).map((name) => ({
        name,
        alternateNames: [],
        roles: [],
      })),
      events: [{ title: "Händelse", people: [], places: ["p1", "p2"] }],
      images: [{ image: 1, places: ["p1", "p2"] }],
    }),
  ),
  // A place needs a page: after, p2's only page is one that was never analysed.
  places: [place("p1", names.map(url)), place("p2", full ? names.map(url) : [url("gone")])],
  groups: [],
});

/** `dataDir` plus the crawl's list of each page's large images: two before, one after. */
async function folder(full: boolean): Promise<string> {
  const dir = await dataDir(data(full));
  const lines = names.map((n) =>
    JSON.stringify({
      url: url(n),
      status: "fetched",
      discoveredAt: "2026-11-01T10:00:00.000Z",
      attempts: 1,
      images: (full ? [1, 2] : [1]).map((i) => ({
        url: `https://www.nykarlebyvyer.nu/bilder/${n}-${i}.jpg`,
        width: 600,
        height: 400,
      })),
    }),
  );
  await writeFile(join(dir, "frontier.jsonl"), lines.join("\n"));
  return dir;
}

test("sync removes many stale links and keeps the others", async () => {
  await emptyDatabase();
  const before = await folder(true);
  const after = await folder(false);
  try {
    await loader("sync", before);
    // The command prints "Upserted:" and then "Removed:"; only the second is about deletes.
    // Playwright forces colour on, so `console.log` puts colour codes around the numbers.
    const output = stripVTControlCharacters(await loader("sync", after));
    const removed = output.split("Removed:")[1];
    for (const table of [
      "page_places",
      "event_places",
      "page_people",
      "image_fact_places",
      "page_images",
    ])
      expect(removed).toMatch(new RegExp(`\\b${table}: 120\\b`));

    const PagePlace = Schema.Struct({ page_url: Schema.String, place_id: Schema.String });
    const EventPlace = Schema.Struct({ event_id: Schema.String, place_id: Schema.String });
    const Person = Schema.Struct({ page_url: Schema.String, name: Schema.String });
    const ImagePlace = Schema.Struct({ image_id: Schema.String, place_id: Schema.String });
    const Image = Schema.Struct({ page_url: Schema.String, image_number: Schema.Int });

    expect(await rows("page_places", PagePlace, ["page_url"])).toEqual(
      names.map((n) => ({ page_url: url(n), place_id: "p1" })),
    );
    expect(await rows("event_places", EventPlace, ["event_id"])).toEqual(
      names.map((n) => ({ event_id: `${url(n)}#0`, place_id: "p1" })),
    );
    expect(await rows("page_people", Person, ["page_url"])).toEqual(
      names.map((n) => ({ page_url: url(n), name: kept })),
    );
    expect(await rows("image_fact_places", ImagePlace, ["image_id"])).toEqual(
      names.map((n) => ({ image_id: `${url(n)}#bild1`, place_id: "p1" })),
    );
    expect(await rows("page_images", Image, ["page_url"])).toEqual(
      names.map((n) => ({ page_url: url(n), image_number: 1 })),
    );
  } finally {
    await removeDir(before);
    await removeDir(after);
  }
});
