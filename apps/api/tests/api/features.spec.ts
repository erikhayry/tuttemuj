import { expect, test } from "@playwright/test";
import {
  ButtonResultsResponse,
  ButtonsResponse,
  extentRank,
  PlacesNearResponse,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { FIXTURE_SPOTS } from "../../../loader/src/fixture.ts";
import { BUTTON_IDS, queryString, SOURCE_HOST, TORGET } from "./support.ts";

// Feature tests: one per thing a client of the API can do (docs/testing.md). They run against the
// real server and the seeded test database, and check the answer the way a client would read it.
// Schemas are the same ones the server answers with, so a shape change fails here first.

test("As the app, I get a sign that the service is up", async ({ request }) => {
  const res = await request.get("/health");
  expect(res.status()).toBe(204);
});

test("As the app, I get places near Torget, nearest first, each with something to read", async ({
  request,
}) => {
  const res = await request.get(`/places/near?${queryString(TORGET)}`);
  expect(res.status()).toBe(200);

  const { places } = Schema.decodeUnknownSync(PlacesNearResponse)(await res.json());
  expect(places.length).toBeGreaterThan(0);

  const distances = places.map((place) => place.distanceM);
  expect(distances).toEqual([...distances].sort((a, b) => a - b));
  // A place is only listed when pages mention it, so the visitor has something to read.
  for (const place of places) expect(place.pageCount).toBeGreaterThan(0);
});

test("As the app, I get only the buttons that have answers at Torget, in a fixed order", async ({
  request,
}) => {
  const res = await request.get(`/buttons?${queryString(TORGET)}`);
  expect(res.status()).toBe(200);

  const { buttons } = Schema.decodeUnknownSync(ButtonsResponse)(await res.json());
  expect(buttons.length).toBeGreaterThan(0);

  const positions = buttons.map((b) => BUTTON_IDS.indexOf(b.button));
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
});

test("As the app, I get at least one button at each of the four test spots", async ({
  request,
}) => {
  for (const { name, lat, lng } of FIXTURE_SPOTS) {
    const res = await request.get(`/buttons?${queryString({ lat, lng })}`);
    expect(res.status(), name).toBe(200);

    const { buttons } = Schema.decodeUnknownSync(ButtonsResponse)(await res.json());
    expect(buttons.length, name).toBeGreaterThan(0);
  }
});

test("As the app, I get answers for each of the 10 buttons, with links to nykarlebyvyer.nu", async ({
  request,
}) => {
  for (const id of BUTTON_IDS) {
    const res = await request.get(`/buttons/${id}?${queryString(TORGET)}`);
    expect(res.status(), id).toBe(200);

    const { button, results } = Schema.decodeUnknownSync(ButtonResultsResponse)(await res.json());
    expect(button).toBe(id);
    for (const result of results) {
      expect(result.button, id).toBe(id);
      // `nearby` answers with places, not pages: it links to the place's main page instead (#176).
      const link = "sourceUrl" in result ? result.sourceUrl : result.mainPage;
      expect(new URL(link).hostname, id).toBe(SOURCE_HOST);
    }
  }
});

test("As the app, I get exact places before streets, and whole villages last, for each button at Torget", async ({
  request,
}) => {
  // #412: Kyrkoby is a village whose single point is right by Torget. By distance alone it came
  // before every building there.
  for (const id of BUTTON_IDS) {
    const res = await request.get(`/buttons/${id}?${queryString({ ...TORGET, limit: 100 })}`);
    expect(res.status(), id).toBe(200);
    const { results } = Schema.decodeUnknownSync(ButtonResultsResponse)(await res.json());

    // The two date lists keep their years in order, so there only the wide places are set apart.
    const byDate = id === "what-happened-here" || id === "on-this-day";
    const ranks = results.map((r) => (byDate ? Number(r.extent === "wide") : extentRank(r.extent)));
    expect(ranks, id).toEqual([...ranks].sort((a, b) => a - b));

    if (id === "nearby") {
      expect(results.find((r) => r.placeId === "kyrkoby")?.extent).toBe("wide");
      // Districts by kind, but set by hand: the square is one spot, not an area.
      expect(results.find((r) => r.placeId === "torget")?.extent).toBe("exact");
      expect(results[0]?.extent).toBe("exact");
    }
  }
});

test("As the app, I get old photos of Storbron that only our own picture descriptions tie to it", async ({
  request,
}) => {
  // #392: a scene place (the bridge seen in the picture, or named by the page in our description)
  // links an image to a place even when no page image fact does. `via: "scene"` marks those.
  const storbron = FIXTURE_SPOTS.find((s) => s.name === "storbron");
  const res = await request.get(
    `/buttons/old-images-from-here?${queryString({ lat: storbron?.lat, lng: storbron?.lng, limit: 100 })}`,
  );
  expect(res.status()).toBe(200);

  const { results } = Schema.decodeUnknownSync(ButtonResultsResponse)(await res.json());
  const fromScenes = results.filter(
    (r) => r.button === "old-images-from-here" && r.via === "scene",
  );
  expect(fromScenes.length).toBeGreaterThan(0);
  for (const r of fromScenes) {
    if (r.button !== "old-images-from-here") continue;
    // Loaded from the site and linked to a page that shows it, like every other old photo.
    expect(new URL(r.imageUrl).hostname).toBe(SOURCE_HOST);
    expect(new URL(r.sourceUrl).hostname).toBe(SOURCE_HOST);
  }
});

test("As the app, I get a 400 error when I ask something the service cannot answer", async ({
  request,
}) => {
  const badRequests = [
    `/places/near?${queryString({ ...TORGET, lat: 10 })}`, // outside Nykarleby
    `/places/near?${queryString({ ...TORGET, radius: "abc" })}`, // not a number
    `/places/near?${queryString({ ...TORGET, radius: 5000 })}`, // wider than the limit
    `/buttons?${queryString({ ...TORGET, limit: 0 })}`, // fewer than one result
    `/buttons/not-a-button?${queryString(TORGET)}`, // not one of the 10 buttons
  ];
  for (const path of badRequests) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(400);
  }
});
