---

name: images-describe
version: 10
description: Look at the site's images and save what each shows, which places are in it and where the photographer stood (point and direction), as derived facts in data/derived/image-scenes.jsonl. Use when the user asks to describe or analyse images, e.g. "/images-describe 10".
---

# Images describe

Describe the next showable images (default 10, **at most 10 per run**, even when a batch issue asks for 20: run the steps twice instead, so the images don't fill the context). Each image is fetched politely to a temporary folder, looked at once, and deleted by the save step. Only our own words and derived facts are stored. See `docs/images-describe.md`.

## Rules

- **Never invent a camera point.** Give `camera` only when at least one **located** place (one with coordinates in the output: `pagePlaces` or `nearby`) is identified, by the caption/page or by seeing it, and the point and bearing follow from those coordinates. List them in `camera.fromPlaces` (gazetteer names). Never use coordinates or the layout of the town from memory.
- Ways to get a camera point:
  - The caption or page says where it was taken from ("vy från vattentornet"): that place's point.
  - Two located things in line (a tower right behind a house): the camera is on that line, on the near side, a plausible distance away.
  - The caption says "from X towards Y": the point of X, bearing towards Y.
- **OSM centres.** A place in `pagePlaces` or `nearby` may carry `osmCentre`: the centroid of its OSM building footprint (`centre` in `data/sources/place-osm.json`, from `place-osm:centres`). Use it instead of the place's own point for camera maths (left/right order, lines); still list the gazetteer name in `fromPlaces`.
- **Aerial photos and the town model**: no camera point. `kind` is `photo` (aerial) or `other` (model), and `subject` starts with "Flygfoto" or "Stadsmodell" so they can be found later.
- **Colourised copies.** When the caption says "AI-kolorering", "kolorerad" or "färglagd", set `colourised: true` and trust the page year over how old the picture looks (the colour is new, the photo is old). Not a page-year mismatch.
- **Colour hint.** `colourHint: true` means the caption or title says "kolorerad", "färglagd" or "AI", or the file name ends in "c" (`BRUMMELBc.jpg`, `kv57ext1c.png`: the site's AI-colourised copies are often named so, but many other names end in c too). A small ✦ mark in a corner of the picture also means AI colouring. The hint is only a hint: a file name ending in "c" also matches modern colour photos (`mirkarac`, `idrgfrnoc`, `69unybac`). Check the picture first: an old b/w photo with tinted, flat, uneven colour is colourised; native colour film or a digital photo (natural colour, modern cars, clothes, signs) is not. Set `colourised: true` only for a colourised old photo. The save step notes hints left without it.
- **AI-generated pictures.** When the page calls the picture AI-generated (made up by an image generator, not a colourised photo), set `aiGenerated: true`, describe it in `subject` ("AI-bild: …"), and give no `camera` and no `era`: nothing in it is evidence. Places only via the page.
- **Copies (#213).** A byte-identical file already described is linked by `images:describe-next` itself (`copy … = …` on stderr) and never shown to you. `maybeCopyOf: <url>` means an image with the same file name, the same name give or take a last F, V or C (`LRAV025F.JPG`, `Lrav025v.JPG`), or a near-identical picture (same dHash, give or take a few bits), is already described: if it is clearly the same picture (even colourised or cropped), set `sameAs: <that url>` and give the same places and camera; no `gem` on a copy.
- `namesSpot: true` means the caption may name the camera spot ("från X mot Y", "utsikt från", "taget från", "sett från", "sett norrifrån", "i riktning mot", "mot norr"): check it first.
- **Panoramas.** A wide view whose spot is known ("utsikt från vattentornet") but that sweeps too much for one direction: give `camera` without `bearing`, and say so in `evidence`.
- **Gems.** Set `gem: true` and `gemReason` (our own words, at most 160 characters) only for a clearly special, sharp old photo: a lost building, a busy street scene, a rare view. About 1 in 10, not more (batch 3 had 18 %: too many). At most 1 per run of 10.
- `bearing`: the compass direction the camera faces (0 north, 90 east). Work it out from the coordinates: 1 m north ≈ 0.000009° lat, 1 m east ≈ 0.00002° lng here.
- `confidence`: `high` only when the caption names the spot and the direction is clear; `medium` when two located landmarks line up; `low` when it rests on street midpoints or on one landmark. Say in `evidence` what is weak.
- No camera for indoor photos, portraits, models, maps, and aerial photos (the altitude makes a ground point meaningless).
- `places`: only gazetteer names. Use the `gazetteer` name printed for each page place, or a name from `nearby`. `via: "page"` when the page ties the image to it; `via: "landmark"` only when you can see it and recognise it with the help of the page (a tower the page names nearby). When the page fact and the picture disagree, trust neither: leave the place out and say so in the report.
- `era`: a decade (1500–2030) only when the image shows clues (cars, clothes, colour film, a year on the page that fits the picture). Leave it out otherwise. A year on the page that does not fit the picture (a modern photo with year 1902) is not an era: report it.
- `subject`: short Swedish words of our own, at most 120 characters. `evidence`: our own words, at most 300 characters. **Never copy the caption or page text.**
- `landmarks`: the fixed list in `packages/schema/src/image-scene.ts` (`church`, `tower`, `bridge`, `river`, `street`, `townhouse`, `people`…). Only what is visible.

## Steps

1. Be up to date: the owner by hand on `main` (`git switch main && git pull --ff-only`); an agent on a fresh branch from `origin/main` for its batch issue (`git switch -c agent/<issue>-<slug> --no-track origin/main`). OSM centres come from `data/sources/place-osm.json`; after it changes, run `pnpm --filter @tuttemuj/crawler place-osm:centres` (one Overpass request).
2. Run `TMPDIR=<a scratch folder> pnpm --silent --filter @tuttemuj/crawler images:describe-next <count> --brief`. It fetches one image every few seconds and prints one JSON line per image: `url`, `pageUrl`, `jpgPath`, `pageType`, `fact` (the page's facts for the image: places, year), `factPlaces` (each `fact.places` name with the gazetteer main name it maps to, `located: true` when it has coordinates, or `unmatched`: use that gazetteer name in `places`, and leave an `unmatched` one out), `pagePlaces` and `nearby` (located places with coordinates), and flags (`namesSpot`, `colourHint`, `maybeCopyOf`). `--brief` leaves out the page title and alt text and keeps the 8 closest `nearby` places within 400 m, plus every tall landmark (Storbron, vattentornet, kyrkan, klockstapeln, Normen) within 1.5 km that is not among them, so the output is small, holds no page text, and a landmark in view can still give a camera point. The last stderr line gives the real queue size (images not described yet, #273). If it exits 75 ("Another site fetcher holds the lock (<job> in <folder>, since <time>). Stop and try later."), another fetcher (a crawl, `images:classify` or another clone's describe run) is using the site (#132, #285): stop and report the message; do not fetch any other way. Always use `--brief`; without it the output holds page words and must never be saved to a file.
3. Look at each `jpgPath` with the Read tool, once.
4. Write one draft per image to `.cache/images-describe/drafts.json`, an array of
   `{ "url", "pageUrl", "subject", "kind", "era"?: { "decade", "evidence" }, "colourised"?: true, "aiGenerated"?: true, "sameAs"?, "places": [{ "name", "via", "evidence" }], "camera"?: { "location": { "lat", "lng" }, "bearing"?, "confidence", "fromPlaces": [...], "evidence" }, "landmarks": [...], "gem"?: true, "gemReason"? }`.
5. Run `pnpm --silent --filter @tuttemuj/crawler images:describe-save`. It checks the drafts (in the batch, gazetteer names, camera places located), appends them to `data/derived/image-scenes.jsonl`, deletes the temporary images and gives back the lock. Fix the drafts and run it again if it complains. If you stop early, run it anyway (with the drafts you have, or `[]`) so the images are deleted.
6. `pnpm data:rebuild` (offline: the scenes feed gems and badges, and CI fails on stale derived files), then `pnpm format`, then commit `data/` as `data: describe N images`. The owner by hand: straight to `main` and push. An agent: on its branch, push and open a PR to `main` that closes the batch issue.
7. Report: how many got places and a camera point, and any page fact that disagrees with its picture.
