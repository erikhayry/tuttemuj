# Images

The app shows the site's images (the site owner has agreed), loaded from nykarlebyvyer.nu and linked to their page. To pick which ones to show, `images:classify` asks [TypeSafe Jev](https://docs.typesafe.ai/images) what each image shows and saves only the answers in `data/images.jsonl`.

## How it runs

- Part of the nightly job, after the crawl (`scripts/nightly.sh`), so the site gets one request at a time. Up to `IMAGE_CLASSIFY_LIMIT` images per night (default 1000), `CRAWL_DELAY_MS` apart, with the crawler's User-Agent. About 15,300 images in total, so roughly 16 nights.
- Each image is written to a temporary folder, converted with macOS `sips` to a JPEG within TypeSafe's limits (each side 280–1568 px; too-thin panoramas are padded with white), sent, and deleted. The image is never stored.
- Logos and headers (`isDecorativeImage`, by file name) are never fetched.
- Needs `JEV_API_KEY` in `.env`. Without it the step does nothing. An API error stops the run and is never saved as an answer.
- Cost: about 1,000–1,900 input tokens per image at $0.042 per million, so well under $1 for the whole site.
- By hand: `IMAGE_CLASSIFY_LIMIT=5 pnpm --filter @tuttemuj/crawler images:classify`.
- It holds the machine-wide site-fetch lock while it runs (#285, `docs/crawling.md`), so it never fetches at the same time as the crawl or an `/images-describe` run; exit 75 means another fetcher holds it.

## The questions

Four yes/no questions (Nouls), worded in `apps/crawler/src/images/questions.ts`. Each is a separate probability, so a street photo can be "building visible" and "people visible" at once:

| Field             | Question                                                                |
| ----------------- | ----------------------------------------------------------------------- |
| `photo`           | Is it a photograph (not a drawing, map, logo, heading or scanned page)? |
| `buildingVisible` | Is a building visible anywhere, even small or in the background?        |
| `peopleVisible`   | Are people visible anywhere, even small or in the background?           |
| `peopleSubject`   | Are the people what the photo is about (a portrait or group photo)?     |

Code decides, not Jev (`packages/schema/src/image-class.ts`):

- **Shown** (`isShowableImage`): `photo` > 0.7 and `buildingVisible` or `peopleVisible` > 0.7.
- **To review** (`needsImageReview`): `photo` between 0.3 and 0.7. Hidden until a person has looked.
- `peopleSubject` is kept for a later "photos of people" filter.

## How it was tested

On 2026-11-24, on hand-labelled images from the site:

1. 30 random images. Asking "is X the main subject" missed most buildings and people that were labelled, because the labels meant "visible". Changing the definition to "visible anywhere, even small" fixed it: no labelled building or person was missed.
2. 30 new random images, with the wording unchanged (not tuned on them):

| Question               | Agrees with the label | Unsure (0.3–0.7) |
| ---------------------- | --------------------- | ---------------- |
| Not a photo            | 29 / 30               | 1                |
| People visible         | 25 / 30               | 4                |
| People are the subject | 24 / 30               | 5                |
| Building visible       | 23 / 30               | 2                |
| **Shown or not**       | **30 / 30**           |                  |

"Building visible" sometimes says yes where the label said no (small or partly hidden buildings), which is harmless for showing. "Building is the subject" was dropped: it disagreed with the labels on 7 of 30.

Known weak spot: a photograph of a printed page or a picture counts as a photo.

## Reviewed images (#117)

Jev was unsure (`photo` 0.3–0.7) about 693 images. Claude looked at each once and answered the same four questions yes or no, in `data/sources/image-reviews.json`. `isShowableImage(c, review)` prefers the review; the loader passes it on.

- `pnpm --silent --filter @tuttemuj/crawler images:review-next [20]` fetches the next unreviewed ones politely (one at a time, `CRAWL_DELAY_MS` apart) into a temp folder as small JPEGs and prints only URLs and paths.
- Write `.cache/images-review/drafts.json` (`ImageReviewDraft[]`), then `images:review-save` merges it and deletes the temp images.
- How it was judged: printed material (ads, posters, covers, cards, labels, newspaper pages with text, maps, satellite images, drawings, paintings, renders) is not a photo. Photographed objects are photos, but have no building or people, so they stay hidden. Interiors and town models count as "building visible". AI-coloured old photos count as photos.
- Optional `gem: true` + `gemReason` (our own words) marks an especially fine old photo, for gamification (#196).
- Result 2026-12-24: 662 reviewed, 157 shown, 505 hidden, 17 gems.
- 2026-12-25 (#230): the 31 images with `photo` exactly 0.30 that a rounding bug (#81) had left out: 5 shown, 26 hidden, 1 gem. Now 693 reviewed, none waiting; 10,282 of 15,348 images showable.

## Versions

Bump `IMAGE_QUESTIONS_VERSION` when the questions, their wording or the model (`JEV_MODEL`, pinned to `jev-1.14.0`) change; every image is then asked again.

- **1**: the four questions above, `jev-1.14.0`.
