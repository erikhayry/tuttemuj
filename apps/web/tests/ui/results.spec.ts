import { expect, type Page, test } from "@playwright/test";
import { ButtonId, ButtonsResponse } from "@tuttemuj/schema";
import { Schema } from "effect";
import {
  backButton,
  buttonList,
  cards,
  openAndLocate,
  SOURCE_URL,
  TORGET,
  text,
} from "./support.ts";

// What the visitor gets at Torget. These need the seeded test database (`pnpm test:db`).

test.use({ geolocation: TORGET, permissions: ["geolocation"] });

/**
 * "On this day" depends on today's date. 1 May has events at Torget in the test data, so the API is
 * asked about that date and all 10 buttons have something to show, whenever the tests run.
 */
const DATE_WITH_EVENTS = { month: "5", day: "1" };

// A 1×1 GIF, served instead of the real images.
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");

test.beforeEach(async ({ page }) => {
  // `route` intercepts requests before they leave the browser. The API still answers for real;
  // only the date is added to the question.
  await page.route("**/api/buttons**", (route) => {
    const url = new URL(route.request().url());
    for (const [key, value] of Object.entries(DATE_WITH_EVENTS)) url.searchParams.set(key, value);
    return route.continue({ url: url.href });
  });
  // The tests must not load the site's images on every run (the crawl is polite, so are we).
  await page.route("https://www.nykarlebyvyer.nu/**", (route) =>
    route.fulfill({ contentType: "image/gif", body: PIXEL }),
  );
});

const open = async (page: Page, id: ButtonId) => {
  await openAndLocate(page);
  await page.getByRole("button", { name: text(`buttons.${id}.label`), exact: true }).click();
  await expect(cards(page).first()).toBeVisible();
};

test("As a visitor at Torget, I only see buttons that have something to tell me", async ({
  page,
}) => {
  // The answer the app itself got, so the test and the screen talk about the same question.
  const answer = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/buttons");
  await openAndLocate(page);
  const { buttons } = Schema.decodeUnknownSync(ButtonsResponse)(await (await answer).json());

  expect(buttons.length).toBeGreaterThan(0);
  for (const { count } of buttons) expect(count).toBeGreaterThan(0);
  await expect(buttonList(page)).toHaveText(buttons.map((b) => text(`buttons.${b.button}.label`)));
});

for (const id of ButtonId.literals) {
  // `nearby` is the one button that answers with places, not with pages to read.
  const gets = id === "nearby" ? "places to walk to" : "answers that link to nykarlebyvyer.nu";
  const question = text(`buttons.${id}.label`);

  test(`As a visitor who asks "${question}", I get ${gets} and can go back`, async ({ page }) => {
    await open(page, id);

    // Every card links to the site. A `nearby` place card links to the place's main page (#176).
    const unlinked = cards(page).filter({ hasNot: page.locator("a.source-link") });
    await expect(unlinked).toHaveCount(0);
    for (const link of await cards(page).locator("a").all()) {
      await expect(link).toHaveAttribute("href", SOURCE_URL);
    }

    await backButton(page).click();
    await expect(buttonList(page).first()).toBeVisible();
  });
}

test("As a visitor at Torget, I see the places around me first and whole villages under their own heading", async ({
  page,
}) => {
  await open(page, "nearby");

  // #412: Kyrkoby's point is right by Torget, but it is a whole village.
  const heading = page.getByRole("heading", { name: text("results.wide"), exact: true });
  await expect(heading).toHaveCount(1);
  // `+` is the list right after the heading; the list before it is about this spot.
  const wide = page.locator("h3.section-title + ul li.card");
  const here = page.locator("ul:has(+ h3.section-title) li.card");
  const kyrkoby = page.getByText("kyrkoby", { exact: true });
  await expect(wide.filter({ has: kyrkoby })).toHaveCount(1);
  await expect(here.filter({ has: kyrkoby })).toHaveCount(0);
  expect(await here.count()).toBeGreaterThan(0);
});

test("As a visitor, I can tap an old photo to read more on nykarlebyvyer.nu", async ({ page }) => {
  await open(page, "old-images-from-here");

  const images = cards(page).locator("a > img.result-image");
  await expect(images).toHaveCount(await cards(page).count());
  for (const image of await images.all()) {
    await expect(image).toHaveAttribute("src", SOURCE_URL);
    // `..` is the link around the image.
    await expect(image.locator("..")).toHaveAttribute("href", SOURCE_URL);
  }
});
