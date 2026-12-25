import { expect, test } from "@playwright/test";
import { expectOnlyCatalogText, openAndLocate, text } from "./support.ts";

// The app itself: installable, and speaking Swedish from the catalog. No database needed.

test.describe("installing", () => {
  test.use({ serviceWorkers: "allow" });

  test("As a visitor, I can add Tuttemuj to my home screen as an app", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      "/manifest.webmanifest",
    );

    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest.name).toBe("Tuttemuj");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) {
      expect((await request.get(icon.src)).status(), icon.src).toBe(200);
    }

    // `ready` resolves only when a service worker has been registered and is active.
    const worker = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return registration.active?.scriptURL;
    });
    expect(worker).toMatch(/\/sw\.js$/);
  });
});

test("As a visitor, I read Swedish on the first screen and when I say no to location", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page.getByRole("button", { name: text("location.allow") })).toBeVisible();
  await expectOnlyCatalogText(page);

  // The screen after a refused position.
  await openAndLocate(page);
  await expect(page.getByRole("button", { name: text("location.retry") })).toBeVisible();
  await expectOnlyCatalogText(page);
});
