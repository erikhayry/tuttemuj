import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { Progress } from "@tuttemuj/schema";
import { Schema } from "effect";
import { ESPLANADEN, openAndLocate, text } from "./support.ts";

// Settings (#111): the game on or off, export, clear and import. Needs the seeded test database.

test.use({ geolocation: ESPLANADEN, permissions: ["geolocation"] });

test("the collection can be hidden, saved to a file, cleared and brought back", async ({
  page,
}, testInfo) => {
  await openAndLocate(page);
  const badgeStar = page.locator(".badge-star");
  await expect(page.locator(".toast", { hasText: text("badges.first-step.title") })).toBeVisible();
  const earned = (await badgeStar.textContent()) ?? "";
  expect(earned).not.toBe(text("game.badges.star").replace("{count}", "0"));

  await page.getByRole("button", { name: text("settings.title") }).click();

  // "Visa märken och pärlor" off hides the star, and stays off after a reload.
  await page.getByRole("switch", { name: text("settings.show-game") }).click();
  await expect(badgeStar).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: text("location.allow") })).toBeVisible();
  await expect(badgeStar).toHaveCount(0);
  await page.getByRole("button", { name: text("settings.title") }).click();
  await page.getByRole("switch", { name: text("settings.show-game") }).click();
  await expect(badgeStar).toHaveText(earned);

  // Export: a file that decodes as the progress.
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: text("settings.export") }).click();
  const file = testInfo.outputPath("samling.json");
  await (await download).saveAs(file);
  const exported = Schema.decodeUnknownSync(Progress)(JSON.parse(await readFile(file, "utf8")));
  expect(exported.badges).toHaveProperty("first-step");

  // The confirm dialog dims the page, starts on Cancel, keeps focus inside and closes on Escape.
  const dialog = page.getByRole("alertdialog");
  await page.getByRole("button", { name: text("settings.clear") }).click();
  await expect(page.locator(".dialog-backdrop")).toBeVisible();
  await expect(dialog.getByRole("button", { name: text("settings.cancel") })).toBeFocused();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // Clear, after the confirm dialog.
  await page.getByRole("button", { name: text("settings.clear") }).click();
  await dialog.getByRole("button", { name: text("settings.clear.confirm") }).click();
  await expect(page.getByText(text("settings.note.cleared"))).toBeVisible();
  await expect(badgeStar).toHaveText(text("game.badges.star").replace("{count}", "0"));

  // Import brings it back.
  await page.getByLabel(text("settings.import")).setInputFiles(file);
  await expect(page.getByText(text("settings.note.imported"))).toBeVisible();
  await expect(badgeStar).toHaveText(earned);
});
