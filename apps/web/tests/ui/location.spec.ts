import { expect, test } from "@playwright/test";
import { buttonList, expectOnlyCatalogText, HELSINGFORS, openAndLocate, text } from "./support.ts";

// What the visitor sees when there is no position, or nothing to tell about it. No database needed.

test("As a visitor who said no to location, I learn how to allow it and can try again", async ({
  page,
}) => {
  // No permission is granted, so the browser refuses the position request.
  await openAndLocate(page);

  await expect(page.getByText(text("location.denied.help"))).toBeVisible();
  await expect(page.getByRole("button", { name: text("location.retry") })).toBeVisible();
  await expect(buttonList(page)).toHaveCount(0);
});

test.describe("far from Nykarleby", () => {
  test.use({ geolocation: HELSINGFORS, permissions: ["geolocation"] });

  test("As a visitor far from Nykarleby, I am told there is nothing here and get no buttons", async ({
    page,
  }) => {
    await openAndLocate(page);

    await expect(page.getByText(text("status.nothing-here"))).toBeVisible();
    // The only buttons left are the badge star (Min samling) and the settings link.
    await expect(page.getByRole("button")).toHaveCount(2);
    await expect(page.locator(".badge-star")).toBeVisible();
    await expectOnlyCatalogText(page);
  });
});
