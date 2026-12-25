import { expect, type Locator, type Page } from "@playwright/test";
import { type MessageKey, message } from "@tuttemuj/messages";
import { sv } from "../../../../packages/messages/src/sv.ts";

// Shared by the UI feature tests: where the visitor stands, what they tap and what must hold.
// Texts come from the same catalog as the app, so rewording a message does not break a test.

export const TORGET = { latitude: 63.522438, longitude: 22.528594 };
/** By Esplanaden, within 50 m of several places: the spot of the gamification tests (#111). */
export const ESPLANADEN = { latitude: 63.5225, longitude: 22.5306 };
/** Far outside Nykarleby, so there is nothing to show. */
export const HELSINGFORS = { latitude: 60.1699, longitude: 24.9384 };

export const SOURCE_URL = /^https:\/\/www\.nykarlebyvyer\.nu\//;

export const text = (key: MessageKey) => message("sv", key);

/** The buttons the list shows (the ones with results here). */
export const buttonList = (page: Page): Locator => page.locator("ul li button.button");

/** The result cards of the open button. */
export const cards = (page: Page): Locator => page.locator("li.card");

export const backButton = (page: Page): Locator =>
  page.getByRole("button", { name: text("nav.back") });

/** Opens the app and taps "use my location". */
export const openAndLocate = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: text("location.allow") }).click();
};

// Messages without `{…}` values, matched exactly. A template such as `{year}` would match anything.
const FIXED = new Set<string>(Object.values(sv).filter((m) => !m.includes("{")));
// The few templates with a number in them that show on screens without data: the badge star.
const COUNTS = [sv["game.badges.star"]].map(
  (m) => new RegExp(`^${m.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, "\\d+")}$`),
);
const isCatalogText = (line: string) => FIXED.has(line) || COUNTS.some((re) => re.test(line));
// "← " is a decoration the view puts before the "back" message.
const withoutArrow = (line: string) => line.replace(/^← /, "");

/** Every piece of text on the screen is a Swedish catalog message. For screens without data. */
export const expectOnlyCatalogText = async (page: Page) => {
  const shown = await page.locator("main.app").evaluate((main) => {
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    while (walker.nextNode()) {
      const value = walker.currentNode.textContent?.trim();
      if (value) found.push(value);
    }
    return found;
  });
  expect(shown.length).toBeGreaterThan(0);
  for (const line of shown) expect(isCatalogText(withoutArrow(line)), line).toBe(true);
};
