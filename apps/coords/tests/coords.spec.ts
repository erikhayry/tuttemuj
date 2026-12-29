import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { REAL_DATA_DIR, TEST_DATA_DIR } from "./paths.ts";

const source = (dir: string, file: string) => join(dir, "sources", file);
const readJson = async (path: string) => JSON.parse(await readFile(path, "utf8"));

/** A hash of every file in the real data/sources, to prove the run did not touch them. */
const hashRealSources = async () => {
  const dir = join(REAL_DATA_DIR, "sources");
  const files = await readdir(dir, { recursive: true }).catch(() => []);
  const hash = createHash("sha256");
  for (const file of files.sort()) {
    const text = await readFile(join(dir, file)).catch(() => "");
    hash.update(file).update(text);
  }
  return hash.digest("hex");
};

test("As the owner, I confirm a proposed point, skip a place and mark one as not in Nykarleby, and only the test files change", async ({
  page,
}) => {
  const realBefore = await hashRealSources();
  const name = page.locator("h2.place-name");
  const input = page.getByRole("textbox", { name: "Coordinates" });

  // Load: the place with a proposal comes first, its point already in the field.
  await page.goto("/");
  await expect(page.getByText("3 places without coordinates")).toBeVisible();
  await expect(name).toHaveText("provgården");
  await expect(page.getByText("Proposed from OpenStreetMap")).toBeVisible();
  await expect(input).toHaveValue("63.5231, 22.5301");

  // Save: the point goes into manual-places.json. The street comes next: the island is on as many
  // pages, but it is a wide place, so it waits until last (#412).
  await page.getByRole("button", { name: "Save" }).click();
  await expect(name).toHaveText("testgatan");
  await expect(page.getByText("Saved: 1 · Not in Nykarleby: 0")).toBeVisible();
  const manual = await readJson(source(TEST_DATA_DIR, "manual-places.json"));
  expect(manual).toContainEqual({
    name: "provgården",
    kind: "building",
    location: { lat: 63.5231, lng: 22.5301 },
  });

  // Skip: nothing is written.
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(name).toHaveText("fjärrholmen");
  expect(await readJson(source(TEST_DATA_DIR, "manual-places.json"))).toEqual(manual);

  // Not in Nykarleby: the place is added to ignored-places.json, and nothing is left.
  await page.getByRole("button", { name: "Not in Nykarleby" }).click();
  await expect(page.getByText("No more places.")).toBeVisible();
  await expect(page.getByText("Saved: 1 · Not in Nykarleby: 1")).toBeVisible();
  expect(await readJson(source(TEST_DATA_DIR, "ignored-places.json"))).toContainEqual({
    name: "fjärrholmen",
    reason: "outside-nykarleby",
  });

  // The skipped place is still open: 3 − saved − ignored.
  await expect(page.getByText("1 places without coordinates")).toBeVisible();
  expect(await hashRealSources()).toBe(realBefore);
});
