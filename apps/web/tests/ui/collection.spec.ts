import { expect, test } from "@playwright/test";
import { ESPLANADEN, openAndLocate, text } from "./support.ts";

// Min samling (#111): visited places, gems and badges. Needs the seeded test database.

test.use({ geolocation: ESPLANADEN, permissions: ["geolocation"] });

test("Min samling shows the visited places and every badge, earned or not", async ({ page }) => {
  await openAndLocate(page);
  await expect(page.locator(".toast", { hasText: text("badges.first-step.title") })).toBeVisible();

  // The star in the header opens the collection.
  await page.locator(".badge-star").click();
  await expect(page.getByRole("heading", { name: text("collection.title") })).toBeVisible();

  // Märken: the earned badge is marked and dated, the others show their rule as a hint.
  const earned = page.locator(".badge-item[data-earned]");
  await expect(earned.first()).toContainText(text("badges.first-step.title"));
  await expect(page.locator(".badge-item:not([data-earned])").first()).toBeVisible();
  await expect(page.getByText(text("badges.walker-100.hint"))).toBeVisible();

  // Platser: at least one visited place, linking to the site.
  await page.getByRole("tab", { name: text("collection.tab.places") }).click();
  await expect(page.locator(".place-card").first()).toBeVisible();
  await expect(page.locator(".place-card a.source-link").first()).toHaveAttribute(
    "href",
    /^https:\/\/www\.nykarlebyvyer\.nu\//,
  );

  // Pärlor: none found yet.
  await page.getByRole("tab", { name: text("collection.tab.gems") }).click();
  await expect(page.getByText(text("collection.gems.empty"))).toBeVisible();

  // Back to the buttons.
  await page.getByRole("button", { name: text("nav.back") }).click();
  await expect(page.locator("ul li button.button").first()).toBeVisible();
});
