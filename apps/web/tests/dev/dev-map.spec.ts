import { expect, test } from "@playwright/test";
import { buttonList, text } from "../ui/support.ts";

// The dev map (`vite dev` only, src/dev/): a developer walks around Nykarleby from a desk and the
// app reacts as it would to the phone's GPS. Needs the seeded test database for the buttons.

test("As a developer, I can teleport and walk on the dev map and the app follows", async ({
  page,
}) => {
  // No map tiles from OpenStreetMap in tests: the map works without them.
  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
  await page.goto("/");

  // The dev map stands in for the GPS: "Använd min plats" gives its position (Torget at first).
  await page.getByRole("button", { name: "Dev" }).click();
  await page.getByRole("button", { name: text("location.allow") }).click();

  const position = page.getByTestId("dev-position");
  const before = await position.textContent();

  // Click a spot a little east of the marker: the app gets the new position and shows buttons.
  const map = page.getByTestId("dev-map");
  const box = await map.boundingBox();
  if (!box) throw new Error("the dev map has no size");
  await map.click({ position: { x: box.width / 2 + 20, y: box.height / 2 } });
  await expect(position).not.toHaveText(before ?? "");
  await expect(buttonList(page).first()).toBeVisible({ timeout: 15_000 });

  // Walk north with the arrow key: 5 m a step.
  const teleported = await position.textContent();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Shift+ArrowUp");
  await expect(position).not.toHaveText(teleported ?? "");
  await expect(buttonList(page).first()).toBeVisible({ timeout: 15_000 });
});
