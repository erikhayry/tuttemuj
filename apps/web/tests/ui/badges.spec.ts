import { expect, type Page, test } from "@playwright/test";
import { PROGRESS_STORAGE_KEY, Progress, WebCameraPoints } from "@tuttemuj/schema";
import { Schema } from "effect";
import { ESPLANADEN, openAndLocate, text } from "./support.ts";

// Badges (#111): progress in local storage, badge checks and toasts. Needs the seeded test database.

test.use({ geolocation: ESPLANADEN, permissions: ["geolocation"] });

test.beforeEach(async ({ context }) => {
  // Opened source pages and images are answered locally: the tests never load the site.
  await context.route("https://www.nykarlebyvyer.nu/**", (route) => route.fulfill({ body: "" }));
});

/** The progress the app saved, decoded with the app's own Schema. */
const saved = async (page: Page): Promise<Progress> =>
  Schema.decodeUnknownSync(Progress)(
    JSON.parse(
      (await page.evaluate((key) => localStorage.getItem(key), PROGRESS_STORAGE_KEY)) ?? "",
    ),
  );

const star = (page: Page) => page.locator(".badge-star");

test("visiting a place earns a badge with a toast, kept on this device", async ({ page }) => {
  await page.goto("/");
  await expect(star(page)).toHaveText(text("game.badges.star").replace("{count}", "0"));

  await openAndLocate(page);
  const firstStep = text("badges.first-step.title");
  await expect(page.locator(".toast", { hasText: firstStep })).toBeVisible();
  await expect(star(page)).not.toHaveText(/★ 0$/);

  const progress = await saved(page);
  expect(Object.keys(progress.visits).length).toBeGreaterThan(0);
  expect(progress.badges).toHaveProperty("first-step");
  // Only place ids and dates are stored, never the position.
  expect(JSON.stringify(progress)).not.toContain(String(ESPLANADEN.latitude));

  // The toast leaves on its own (3 s).
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 6_000 });

  // After a reload the badges are still there, and the same place earns no new toast.
  await page.reload();
  await expect(star(page)).toHaveText(
    text("game.badges.star").replace("{count}", String(Object.keys(progress.badges).length)),
  );
  await openAndLocate(page);
  await expect(page.locator("ul li button.button").first()).toBeVisible();
  await page.waitForTimeout(1_000);
  await expect(page.locator(".toast")).toHaveCount(0);

  // Opening an answer's page on nykarlebyvyer.nu is recorded too.
  await page.locator("ul li button.button").first().click();
  const link = page.locator("a.source-link").first();
  const href = await link.getAttribute("href");
  await link.click();
  await expect.poll(async () => (await saved(page)).sourcesOpened).toContain(href);
  expect((await saved(page)).buttonsUsed.length).toBe(1);
});

test("standing where a photographer stood earns the photographer badge", async ({
  page,
  context,
}) => {
  // The first camera point of the built game files, so the test follows the data.
  const response = await page.request.get("/game/cameras.json");
  const [camera] = Schema.decodeUnknownSync(WebCameraPoints)(await response.json());
  if (!camera) throw new Error("public/game/cameras.json has no camera points");
  await context.setGeolocation({ latitude: camera.point.lat, longitude: camera.point.lng });

  await openAndLocate(page);
  const toast = page.locator(".toast", { hasText: text("badges.photographer.title") });
  await expect(toast).toBeVisible();
  const progress = await saved(page);
  expect(progress.badges).toHaveProperty("photographer");
  expect(progress.cameraSpots).toContain(camera.imageUrl);
  // Only the image URL is stored, never the position.
  expect(JSON.stringify(progress)).not.toContain(String(camera.point.lat));
});
