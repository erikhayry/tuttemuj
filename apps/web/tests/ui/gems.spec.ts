import { expect, test } from "@playwright/test";
import { ButtonResultsResponse, type WebGem, WebGems } from "@tuttemuj/schema";
import { Schema } from "effect";
import { ESPLANADEN, openAndLocate, text } from "./support.ts";

// Gems in the results (#111): the hint, the "Pärla" ribbon, the toast and Min samling.
// Needs the seeded test database.

test.use({ geolocation: ESPLANADEN, permissions: ["geolocation"] });

const BUTTON = "stories-from-here";

test("a gem nearby is hinted, shows a ribbon on its result and is found", async ({
  page,
  context,
  request,
}) => {
  await context.route("https://www.nykarlebyvyer.nu/**", (route) => route.fulfill({ body: "" }));

  // The test data changes with the crawl, so the gem is made from the first story the API gives
  // here, placed where the visitor stands. The app gets it instead of the real gem file.
  const spot = { lat: ESPLANADEN.latitude, lng: ESPLANADEN.longitude };
  const answer = await request.get(`/api/buttons/${BUTTON}`, {
    params: { ...spot, radius: 200 },
  });
  const { results } = Schema.decodeUnknownSync(ButtonResultsResponse)(await answer.json());
  const story = results[0];
  if (story === undefined || !("sourceUrl" in story)) throw new Error("no story at Esplanaden");
  const gem: WebGem = {
    id: "story-test",
    kind: "story",
    placeId: story.placeId,
    point: spot,
    sourceUrl: story.sourceUrl,
    why: "En testpärla.",
    rarity: "sällsynt",
  };
  await page.route("**/game/gems.json", (route) =>
    route.fulfill({ json: Schema.encodeSync(WebGems)([gem]) }),
  );

  await openAndLocate(page);
  await expect(page.getByText(text("gems.nearby"))).toBeVisible();

  await page.getByRole("button", { name: text(`buttons.${BUTTON}.label`), exact: true }).click();
  const gemCard = page.locator("li.card[data-gem]");
  await expect(gemCard.first()).toContainText(text("gems.ribbon"));
  await expect(gemCard.first()).toContainText(gem.why);
  await expect(page.locator(".toast", { hasText: text("game.toast.gem") })).toBeVisible();

  // Found: no more hint, and the gem is in Min samling.
  await page.getByRole("button", { name: text("nav.back") }).click();
  await expect(page.locator("ul li button.button").first()).toBeVisible();
  await expect(page.getByText(text("gems.nearby"))).toHaveCount(0);
  await page.locator(".badge-star").click();
  await page.getByRole("tab", { name: text("collection.tab.gems") }).click();
  await expect(page.locator(".tab-panel li.card[data-gem]")).toContainText(gem.why);
});
