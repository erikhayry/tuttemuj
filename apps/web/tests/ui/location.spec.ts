import { expect, test } from "@playwright/test";
import { buttonList, expectOnlyCatalogText, HELSINGFORS, openAndLocate, text } from "./support.ts";

// What the visitor sees when there is no position, or nothing to tell about it. No database needed.

test("denying location explains how to allow it and offers a retry", async ({ page }) => {
  // No permission is granted, so the browser refuses the position request.
  await openAndLocate(page);

  await expect(page.getByText(text("location.denied.help"))).toBeVisible();
  await expect(page.getByRole("button", { name: text("location.retry") })).toBeVisible();
  await expect(buttonList(page)).toHaveCount(0);
});

test.describe("far from Nykarleby", () => {
  test.use({ geolocation: HELSINGFORS, permissions: ["geolocation"] });

  test("a spot with nothing around shows the 'nothing here' message and no buttons", async ({
    page,
  }) => {
    await openAndLocate(page);

    await expect(page.getByText(text("status.nothing-here"))).toBeVisible();
    await expect(page.getByRole("button")).toHaveCount(0);
    await expectOnlyCatalogText(page);
  });
});
