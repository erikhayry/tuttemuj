# Image scenes (`/images-describe`)

Claude looks at the site's images and saves, per image, what it shows, which gazetteer places are in it and, when located landmarks allow, where the photographer stood and which way they faced. Rows go to `data/derived/image-scenes.jsonl` (`ImageScene` in `packages/schema/src/image-scene.ts`). They feed "Visa gamla bilder härifrån" and the game (#97).

## How it runs

- `images:describe-next [n]` picks showable images (`isShowableImage`) not described yet, one per page, those whose page facts name a located place first. It fetches each like `images:classify` does: one at a time, `CRAWL_DELAY_MS` apart, the crawler's User-Agent, into a temporary folder (`TMPDIR`), converted to a JPEG with `sips`. It prints the JPEG path and the page context to stdout; `.cache/images-describe/batch.json` keeps only URLs and paths. `--brief` (#267, what the skill uses) leaves out the page title and alt text and prints one compact JSON line per image: only derived data (URLs, located places, the page's facts for the image, flags), with only the 8 closest `nearby` places (#271), plus the tall landmarks (Storbron, vattentornet, kyrkan, klockstapeln, Normen) within 1.5 km that are not among them (#282), so a camera point is not blocked when one is in view. Each brief line also carries the image's queue `tier` (0 first, see `tier` in describe-candidates.ts) and `lowered: true` when it was ranked lower in its tier as indoor or modern (#327), so a batch report can say how many top-tier images got a camera point (#335). Gazetteer names that share one point are one `pagePlaces`/`nearby` entry under `--brief` (#350): the main name (one with an OSM centre, else the shortest) plus at most 2 others in `aka`, all gazetteer names that `images:describe-save` accepts; coordinates are rounded to 6 decimals. On the first 200 queued images this took the brief line from 989 to 932 bytes on average (top 20: 2162 → 1978). The full output adds the same tall landmarks after its 15 closest places (#292). `nearby` is measured from the first located place in the image's facts; when they name none, from the page's located places (#365): their centroid when all lie within 400 m of it, else the first one. On the queue of 27 December 2026 (1941 images, one per page) this took images with an empty `nearby` from 1917 to 385 (those pages have no located place).
- Indoor and modern last in a tier (#327): batch 15 reached 2006–2024 photos after about 40 images, and Jev put an exhibition photo in tier 1 (`buildingVisible` 0.89). `lowered` in `describe-hints.ts` ranks, within a tier, likely indoor photos (`buildingVisible` under 0.9, or caption words for a room or exhibition) and clearly modern ones (year from 2000, a 20xx year or camera numbering like `DSC_1234` in the file name, the 400-year jubilee) behind the rest, offline from stored data. On the described images, `buildingVisible` under 0.9 got a camera point 2% of the time against 13% above; the modern test catches 841 of 919 rows with an era from 2000 on and no older one. Nothing is dropped. On 2026-12-27 the top 60 (all tier 1) went from 9 indoor or modern (3 indoor, 7 modern) to 0; tier 1 now has 64 pages before the first lowered one (was 11). Under `--brief`, `lowered: true` is printed only when the image was lowered; a line without it means false (#406). The field is rarely seen in a batch because lowered images sort behind the rest of their tier: on 2026-12-28, 1,106 of the 1,681 queued pages had one, the first at place 318 (tier 3), so a batch of 60 shows none.
- Queue order and count (#273): within a rank, pages with no image described yet come first, and a page with 3 or more described (a series, like the Storbron 2019 construction photos) goes behind every other page unless the caption names the camera spot. The closing stderr line counts images not described yet (7,743 on 2026-12-27), not pages (2,629): the old page count dropped only when a page's last image was done.
- Mixed runs (#309): after sorting, `mixRuns` (`describe-mix.ts`) fills each window of 10 with the first candidate (within 100 places of the queue) whose site section (URL folder, e.g. `/sidor/klassfot/`) and first located place are both new to the window, else one with a new section. Batch 12 got runs of class photos, Lucia and Smeds bladet; on 2026-12-27 the first three runs went from 4, 5 and 5 sections to 10 each (13 → 18 sections in the top 30).
- Tiers (#314): batch 13 got 0 camera points in 110 images, because the v9 order served event, portrait and indoor photos. `tier` in `describe-candidates.ts` now sorts first: captions that name the spot; then images whose page facts name a located place and that Jev sees as an outdoor view (`buildingVisible` > 0.5, `peopleSubject` < 0.5); then the same with people as the subject; then unlocated outdoor views; other non-people images; people in front of unlocated buildings; and portraits, indoor and event photos (low `buildingVisible`, high `peopleSubject`) last. Inside a tier the old order holds (two-landmark fix, building view, series last, nothing described first, older first). `mixRuns` only reaches within the tier of the next in line. On 2026-12-27 the top 30 went from `peopleSubject` median 0.67 and 21 of 30 with `buildingVisible` > 0.5 (median 0.93) to median 0.02 and 30 of 30 (median 0.96); all 30 name a located place before and after; 18 → 17 sections. Tier 1 holds 370 pages.
- `factPlaces` (#314): each `fact.places` name with the gazetteer main name it maps to: the page place's geocoded name (`located: true`), else its name or an alternate name in the gazetteer, else `unmatched`. In the top 30: 100 names, 81 located, 0 unmatched. A name that maps to a place but whose link place-exclusions.json removes for this page shows `unmatched` with `excluded: true` (#370): it is left out on purpose, not a missing alias (KYRKTUPP's "Barnhemmet").
- Tall landmarks from the page (#370): when `nearby` is measured from the page's anchor (#365), a tall landmark within 1.5 km of any located page place is added too, since a list page's first place can be far out of town (`vyer/alven18.jpg`: Alön, 8 km, while klockstapeln is in the picture). On 2026-12-27, 211 of 1,922 queued pages' next images gained a tall landmark; 1,519 use the page anchor and 379 have no located place at all (no town-centre guess: nothing says such a page is in town).
- Copies: a byte-identical file is linked to the described row (#213). The fingerprint also keeps a 64-bit dHash of the picture (#273), computed from the temporary JPEG before it is deleted; a picture within 5 bits of a described one (8 until #406), or with the same file name, is shown as `maybeCopyOf` for Claude to compare by eye. So is the same file stem give or take a last F, V or C (#309, `nameKey` in `find-copy.ts`: `LRAV025F.JPG` and `VANDRING/Lrav025v.JPG`), which also catches rows described before dHash. 40 such stem groups were already described, 35 of them without `sameAs`. Since #319 the stem also drops a last D or P (details `fgar064d`, panoramas `vyfrkt1p`), and a stem one letter apart (`joupers` / `jouperp`) counts when the dHash is within 20 bits. On the described set (3 300 rows) the D/P cut adds 21 pairs, about 9 of them the same picture or a crop of it; the one-letter rule alone would add 133 pairs with 4 real copies, but with the dHash bound it adds 1 pair, a real copy. Pairs with unrelated names (`LRIV043F` / `LRE----F`, `043utsik` / `247nybro`) are still only found by eye. Rows linked by `sameAs` share a camera point: builders fill a missing camera from the partner (`withSameAsCameras`, #319), else from the nearest row further along the links (#370). Two rows may name each other (027bergfeldt.jpg / 027bergfeldtc.png): the walk visits each row once, so cycles end and count once; `data:audit` lists them as `same-as-cycle`. A `maybeCopyOf` image also gets `maybeCopyPlaces` (#397): up to 8 place names of the described row it may copy, so the describer need not look them up in `image-scenes.jsonl` (none when the partner was handed out earlier in the same run).
- Name hints need a close picture across folders (#406): batch 33 got `maybeCopyOf` for different pictures that only shared a file name in another folder (`turist59/kuddnas.jpg` / `carmen/kuddnas.jpg`) or a bare number (`andersson/09.jpg` / `socklotsk/09.jpg`). `nameMatchOk` in `find-copy.ts` now asks for a dHash within 20 bits when a same-name or same-stem match is across folders or the name is a bare number. When the described row has no dHash (before #273), only a code-like stem (letters and digits, like `lrav025`) still counts across folders. Matches within one folder are unchanged. The plain dHash bound went from 8 to 5 bits: 6 to 8 bits gave 1 real copy and 5 different pictures (`ABONDEKY.JPG` / `valkommen11nd.jpg` was 7). Replayed over the described rows (4,410 lines, 1,779 with a dHash), hints went from 185 to 128 with the name rule and to 122 with the 5-bit bound. Hints whose rows are not joined by `sameAs` dropped from 87 to 31. Hints that found a `sameAs` partner went from 93 to 86, so 7 real copies are no longer pointed out, mostly same-name word files across folders whose old row has no dHash.
- Colour hint from the file name alone (a last "c") is weak: the save step only mentions it as `info:`, not as a missing `colourised` (#319).
- Colour hint (#273): the caption or title words, or a file name ending in "c", maybe with one digit after it (#346: `sjukhuspersonal54fc2.jpg`; adds 2 described images, 1 colourised) (31 of the 75 such images described so far were colourised, and 31 of the 59 colourised ones have the suffix).
- Claude reads each JPEG once and writes `.cache/images-describe/drafts.json` (skill: `.claude/skills/images-describe/SKILL.md`).
- `images:describe-save` checks the drafts (in the batch with the batch entry's `pageUrl`, #327; gazetteer names, camera places located). An alternate name that only one gazetteer entry lists ("Hällgrund", "Nykarleby museum") is accepted and saved as that entry's name (#282), appends them and deletes the temporary folder. The image is never stored.
- One site fetcher per machine at a time (#132, #285): `images:describe-next` takes the site-fetch lock (`SITE_FETCH_LOCK`, default `~/.cache/tuttemuj/site-fetch.lock`, shared with the crawl and `images:classify`; see `docs/crawling.md`) and exits 75 without fetching when another fetcher holds it; `images:describe-save` gives it back. A lock older than 3 hours is taken over. `site-lock status` shows it; `site-lock release` frees this clone's describe lock after a run that stopped before saving.
- Nightly (#132): `scripts/nightly-extract.sh` runs `/images-describe 10` three times after the extract passes, never during the crawl (see `docs/crawling.md`).
- Mirrored scans (#340): `mirrored: true` on a mirror-image scan (`hus/BANKGJUL.JPG`, lettering backwards). The save step rejects a bearing on it; the builders (badges, gems, the web game data) read rows through `currentScenes`, which keeps a mirrored row's camera point but drops its bearing, also one filled from a `sameAs` partner. The audit warns about a stored one.
- Reprinted photos (#358): a page year 30 or more years from the `era` we described (`eraClashes` in `packages/schema/src/image-year.ts`) is taken as the article's year, not the photo's. Photo gems then show the era's decade ("ca 1900-talet"), the loader writes no year to `image_facts`, and `data:audit` lists it as `era-clashes-page-year`. A colourised copy never clashes. On 2026-12-27 this hit 2 of 1,980 described images with both a page year and an era: the describer is shown the page year and copies it into `era` when it fits (1,943 era notes cite the page), and when it does not fit it mostly leaves `era` out, so most reprints (e.g. `jt/kovjoki87.jpg`) are not caught here. A fix at the source is an extract skill change (follow-up).
- Year mismatch (#362, v13): `yearMismatch: true` on a scene says the describer saw the picture contradict the page year (a reprint, a date stamp), even with no `era`. `pageYearClashes` (same file) counts it like an era clash, also on a colourised copy: gems show the era's decade or no year, the loader writes no year, and `data:audit` lists it as `year-mismatch-page-year`. A byte-identical copy on another page does not inherit the flag, since that page's year may be right.
- Landmark looks (#340): `landmark-looks:build` (in `pnpm data:rebuild`) writes `data/derived/landmark-looks.json`: the landmarks recognised in at least 3 pictures (at most 12), each with up to 4 looks: the first clause of a row's `places[].evidence` (our own words), most shape, colour and material words first, with the image it comes from. Rows waiting for a re-describe are left out. On 2026-12-27: 9 landmarks, 33 looks. Since #378 only buildings and structures count (gazetteer kind `building` or `landmark`, so no rivers or areas), frame positions ("till höger", "i förgrunden", "mitt i bilden") are cut from a look, a clause naming another image's file is a source, and a look must be distinctive: a feature word (torn, spira, lanternin, valv, bro, kupol, cistern, räcke, skylt, damm…) or a colour plus a shape, in the part about the thing itself (not "bakom bron"). "Stort hus med rött tak" and "Vatten i förgrunden" are gone. A landmark with no look left is dropped. After #378: 8 landmarks, 27 looks (nykarleby älv dropped; föreningsbanken 3 → 1 looks).
- Kyrkan or klockstapeln (#410): both have a tower with a lanternin and a spire, so "torn med lanternin och spira" fits either. `landmark-distinct.ts` lists, per landmark, features our own saved evidence names for one and never the other: kyrkan's clock face (urtavla) or its tower on the church body (kyrktak, kyrkobyggnad, "kyrka med … tak"); klockstapeln free-standing (fristående) or the smaller tower. Colour is not used: the evidence calls both gul and vit. `landmark-looks:build` keeps at least one look naming such a feature (the best one takes the last place if none of the top 4 does) and logs it as `tells apart:`. On 2026-12-28 the file did not change: kyrkan already kept "Gult kyrktorn med urtavla och vit lanternin" and all 4 klockstapeln looks say fristående; the rule makes that hold as rows change.
- Printed text and landmark looks (#374, v14): batch 25 left `souvenir/klis02.jpg` (kyrkan and Storbron) and `VBBextra1P.jpg` (printed "Seminariet") without places, because the page lists none and nothing was `nearby`. A place may now be added (a) when text printed on the image names it and it is a gazetteer name, evidence starting `printed text:`, or (b) when it is one of the landmarks in `landmark-looks.json` and the picture clearly matches its looks, evidence starting `landmark looks:`. Both use `via: "landmark"`; never from memory alone. `images:describe-save` accepts any gazetteer name (it never required a page or `nearby` name), checks that a tagged place has `via: "landmark"` and that a `landmark looks:` name is in `landmark-looks.json` (`describe-evidence.ts`). `--brief` ends with one `{"landmarkLooks":[…]}` line with those names. `landmark-looks:build` skips tagged evidence as a look, so looks never feed on themselves.
- Christmas stars last (#374): about 1 in 6 images of batch 25 were Christmas-star photos from `bilder/stjarn/`, none with a place. `isChristmasStar` in `describe-hints.ts` adds 4 to `lowered`, so they go behind indoor and modern photos in their tier; nothing is dropped. On 2026-12-27 (6,095 queued images, 1,892 pages, all of the top 60 in tier 3) the top 60 went from 5 star photos to 0 (5 other images came in), and the first star moved from place 8 to place 920; 43 pages still queue one.
- Not Nykarleby last (#397): about 11 of 60 images in batch 30 were of Vasa, Oregon, Kronstadt, Pedersöre and the like. `offsite` in `describe-offsite.ts` puts an image last in its tier (before `lowered`) when its located places all lie more than 30 km from Nykarleby torget (every gazetteer place is within ~25 km), or when every place it names is `unmatched` (no coordinates, no gazetteer name); an image whose facts name no place falls back to the page's places, and one with no place at all is never offsite. The per-page pick prefers a Nykarleby image too, and `mixRuns` does not pull an offsite image ahead of a Nykarleby one. `--brief` marks such images `offsite: true`. Nothing is dropped. On 2026-12-28 (5,860 queued images, 1,737 pages, all of the top 60 in tier 3) the top 60 went from 3 offsite images to 0, and 51 pages still queue one (was 56; 5 pages now pick another image first). Most batch 30 outliers had no image fact or a page full of Nykarleby places, so this only catches about 3 of those 11.
- `vykort/ILL/` last too (#410): story pages pull these postcards into the queue, but of the 60 described by batch 34, 49 (82 %) got no Nykarleby place, against 8 % for other `vykort/` images and 14 % for the rest. `offsite` now counts every `vykort/ILL/` image as offsite, so it goes last in its tier and `--brief` marks it `offsite: true`. Nothing is dropped. On 2026-12-28 the top 60 went from 4 `vykort/ILL/` images (queue positions 29–43) to 0 (the first is now at 700).
- Re-describes (#340): rows are append-only. `data/sources/image-redescribe.json` lists images to describe again (`url`, `since`, `reason`). While an image's latest row is older than `since`, `images:describe-next` hands it out before every tier (never as a copy of its own old row) with `redescribe: <reason>`, and the save step appends the new row. Readers take the later row for a URL (`latestScenes`). `since` must not be in the future (#346): the loader (`readRedescribes`, used by `images:describe-next` and `pnpm data:rebuild`) refuses the file, since a future `since` keeps an image queued after its new row. The first three (batch 19, Normen?) were re-described in #345 and removed; `hus/kommgard.jpg` is listed for a tower that is likely klockstapeln, not kyrkan. Copies made from an old row keep its words.
- Image-level place exclusions (#382): `data/sources/image-place-exclusions.json` (`ImagePlaceExclusion`: `imageUrl`, `place` as the page's image fact writes it, `reason`, `reportedIn` a batch comment URL) unlinks one image from a place its fact names but the picture doesn't show (`vykort/ILL/JAKOBTHK.JPG`: a Jakobstad card; `stjarn/nygardcj.jpg`: a star in a window, not the match factory). `withoutExcludedImagePlaces` takes the name out of the image fact right after data/pages is read, in the loader (`image_fact_places`, and the scene links in `image_places`, #392), `entities:build`, `badges:build`, `gems:build` and `images:describe-next` (the name leaves `fact`, `factPlaces` and `located`). `page.places` is untouched, so the page keeps its own link; `place-exclusions.json` is the per-page tool. `data:audit` fails on an entry whose image is on no crawled page or whose place no image fact for it names. Seeded with 5 entries (4 images) from batches 17, 18, 25 and 26.
- Scene places in Supabase (#392): the loader writes `image_places`, one row per image URL and place, from page image facts and from `currentScenes` places (`apps/loader/src/image-places.ts`). A scene name that fits several places is resolved by `apps/loader/src/scene-names.ts` (#396): the single (located) place, else the single (located) one the image's own pages link to, else the one whose own name is the scene's name; otherwise it is left out. `source` is `page_fact`, `scene` or `both`; `via` says how the scene knew (`page`, `landmark`, or `same_as` for a place shared from a `sameAs` copy). A scene name matches a place's name, alias or gazetteer name; a name several places share counts only when exactly one of them is located. AI-generated rows give no links, and image-place exclusions apply to scene names too. `button_old_images_from_here` reads `image_places` and answers `via: page | scene`. Camera points are not in the database yet (proposal in PR #392's description).
- Batches add exclusions (#385, v15): when a batch leaves out a page image fact's place because the picture clearly contradicts it (another town, printed text naming something else, the place plainly not in view while the fact is about this picture), it writes a row to `.cache/images-describe/exclusions.json` (`imageUrl`, `place` as the fact writes it, `reason` in our own English words, `reportedIn` the batch issue URL). Never for "unsure". `images:describe-save` checks the rows with the drafts (schema, image in the batch, an image fact for it names the place, the same test `data:audit` runs), appends the new ones to `data/sources/image-place-exclusions.json` one per line, skips duplicates (same image and place, case ignored) and deletes the cache file. `images:exclude-place <rows.json>` adds rows the same way outside a batch (`add-image-exclusions.ts`).
- Shared places across copies (#390, v16): rows linked by `sameAs` are one picture, but a larger copy often shows landmarks its cropped twin's row lacks (`km17520` / `km17520f`, `km00808`, `km10347`). `withSameAsPlaces` (`packages/schema/src/image-scene-places.ts`), called by `currentScenes`, gives each row its own places first, then the other places of its group (each name once; the whole group, cycles safe; AI-generated rows neither give nor get). The file is unchanged. On 2026-12-28 (4,154 current rows) 50 rows gained 61 places; none hit an image-place exclusion.
- One `kind` rule (#390, v16): a printed or published card is `postcard`, whatever the view; aerial cards had been `photo` in some batches and `postcard` in others. Old rows are unchanged.
- Lead for the next batch (#390): `LRIV024F` and `LRIV024D` were flagged as a possible copy but not compared. Compare them by eye and set `sameAs` if they are the same picture.
- Runs in Claude Code on the subscription, like `/extract-pages`. About 2,000 tokens of context per image, so batches of 10.

## Camera point rules

A camera point is never guessed. It needs at least one located gazetteer place that is identified (by the caption or the page, or seen in the picture) and listed in `fromPlaces`. Ways: the caption names the spot ("från vattentornet"); two located things line up (a tower right behind a house); "from X towards Y". No camera for indoor photos, portraits, models, maps or aerial photos.

## Pilot (2026-12-24, 30 images)

Three batches of 10 from the top of the queue (images whose page facts name a located place, stable shuffled order).

| Measure                           | Count                                                  |
| --------------------------------- | ------------------------------------------------------ |
| Images described                  | 30                                                     |
| Kinds                             | 25 photo, 3 postcard, 1 portrait, 1 other (town model) |
| With at least one gazetteer place | 30 (5 also with a place recognised in the picture)     |
| With a camera point               | 7 (3 medium, 4 low, 0 high)                            |
| With an era (decade)              | 9                                                      |
| Most common landmarks             | townhouse 13, river 9, people 8, street 7, tower 6     |

All 30 have places because the queue starts with images the page already ties to a located place; the rest of the 3,500 showable images will score lower.

### Spot checks (judged by hand)

| Image                                       | Result                                                                                                                                                                           |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bilder/hus/GRONHUFH.JPG` (Grönhuset)       | Good. The water tower stands right behind Grönhuset; the line through both (63°) matches the bearing from the square to the house (71°). Camera on the square, medium.           |
| `bilder/uppslags/UF19832.JPG`               | Good. The caption gives the water tower as the spot; the streets named lie west-southwest of it (245–256°). Medium only because the direction comes from street midpoints.       |
| `bilder/hus/kyrkanvic.jpg` (church, bridge) | Doubtful. Bridge in front, church ahead: camera at the bridge facing east. But the second tower is to the right, where the gazetteer points put the bell tower to the left. Low. |
| `bilder/vyer/vyer_180325_1.jpg`             | Rule held. The page fact says Bangatan and the dairy, but the picture shows a yellow building with a tower that does not fit; no camera given, only Bangatan via the page.       |
| `bilder/hus/kallbacksg_finnac.jpg`          | Page fact wrong for the picture: year 1902, but it is a modern digital photo. No era given. Image facts' `year` sometimes belongs to the house, not the photo.                   |

### What we learned

- Captions that name the spot ("från", "utsikt från … mot …") give the best camera points. A later version could look for them first.
- Street points are midpoints, so camera points from streets are rough. Building points work better.
- Aerial photos and the town model are common and need their own handling (no ground camera).
- Gazetteer points close together (church, bell tower) are sometimes not exact enough to check left/right order.

## Batch 3 (#208, skill version 3)

15 batches of 20. Queue order: captions that name a camera spot or a compass direction first (about 105 of 15,725 alts), then photos from before 1950 (page year, or an old year in the caption), then the rest. Batches 1–7 and 11–15 were mostly old photos; batches 8–10 were compass captions, mostly 1950–2010.

| Measure                           | Count                                       |
| --------------------------------- | ------------------------------------------- |
| Images described                  | 300                                         |
| With at least one gazetteer place | 268                                         |
| With a camera point               | 47 (3 high, 12 medium, 32 low); 0 panoramas |
| Era before 1950                   | 206                                         |
| Gems                              | 54 (18 %, more than the ~1 in 10 aimed at)  |

### Spot checks (judged by hand)

| Image                                            | Result                                                                                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `bilder/diverse/VYFRKT2.JPG` (from church tower) | Good, high. The caption names the tower and the direction; the bell tower east of the church shows where the OSM centres put it.            |
| `bilder/hus/KYRKOBOM.JPG` (toll bar, 1880s)      | Good, medium. Bell tower right of and behind the church: camera at the east end of the bridge, south of the line between their OSM centres. |
| `bilder/birck3/285DYHRS.JPG` (square)            | Good, medium. Two buildings line up in the right order (316° left, 339° right) from a point on the square.                                  |
| `bilder/fakta/ESPENSYN.JPG`                      | Plausible, low. Bell tower (240°) left of the church (247°); one pair of close points, so low.                                              |
| `bilder/diverse/ALVVYJLB.JPG`                    | Rule held. The caption's point contradicts what the picture shows, so no camera.                                                            |

### What we learned

- OSM footprint centres (`place-osm.json` `centre`) fix the church / bell tower order: the bell tower lies east of the church. Left/right checks now work.
- Compass captions on address pages give many cameras, but only low ones: the address points are rough and the pictures are mostly after 1950.
- Captions are often copied between pages and do not fit the picture (about 10 cases). AI-colourised or AI-made images (sparkle watermark) are common and not marked on the page.
- "sett norrifrån"-style captions are not yet caught by the spot pattern.

## Batch 4 (#213, skill version 4)

15 batches of 20, old photos first (the queue after batch 3). New in version 4: the spot test also catches "sett norrifrån" and "i riktning mot"; every new row stores the file's size and SHA-1 (`fingerprint`), so a byte-identical file on another page is linked by `images:describe-next` without a new look; a same-name file already described is pointed out (`maybeCopyOf`) and Claude sets `sameAs` when it is clearly the same picture; caption colour words give a `colourHint`.

| Measure                           | Count                                                 |
| --------------------------------- | ----------------------------------------------------- |
| Images described                  | 300 (231 photo, 54 portrait, 12 postcard, 3 other)    |
| With at least one gazetteer place | 102                                                   |
| With a camera point               | 1 (low)                                               |
| Era before 1950                   | 271                                                   |
| Colourised                        | 25 (most found by the AI sparkle, not by the caption) |
| Copies linked (`sameAs`)          | 7 by eye, 0 byte-identical                            |
| Gems                              | 20 (7 %)                                              |

### Spot checks (judged by hand)

| Image                                                 | Result                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `vykort/NY/NY_A/NYAK026F.JPG` (church, bridge)        | Plausible, low. Bridge left, church centre, bell tower right: camera on the south bank facing north. The distance is a guess.         |
| `bilder/sparb100/lararkolc.jpg`                       | Copy found. A colourised copy of `bilder/personer/KOLL1887.JPG` (1887 group at a table): `sameAs` and `colourised` set.               |
| `vykort/KM/KMA/efomt010f.jpg`                         | Rule held. The new "söderifrån" pattern put it first, but it is an aerial view, and the page fact (Bangatan) does not fit. No camera. |
| `bilder/storbron_an/18_Nykarleby_Harry_A_Nyman_2.jpg` | Rule held. Church and bell tower are visible behind the bridge, but the bridge has one point and no direction, so no camera.          |
| `bilder/fordon/wa_backf.jpg`                          | Good. The bank's name on the facade identifies Föreningsbanken (`via: landmark`). Gem: a family car in front of it in 1924.           |

### What we learned

- The old-photo queue is mostly portraits and group pictures: only a third have a place and almost none a camera point. For camera points, the queue should put images whose page facts name located places first again.
- The same old photo often appears on several pages, often once in black and white and once AI-colourised (the bridge series, the 1887 group, the folk high school building site). The files differ, so the SHA-1 does not catch them; only looking does.
- Older rows have no `fingerprint`, so byte-identical copies of them are not caught yet.
- Captions copied between pages still do not fit the picture now and then (a 1910s caption on a modern colour photo, a 1940–41 class caption on a 1950s scout group).

## Batch 5 (#215, skill version 4)

15 batches of 20. New queue order in `describe-candidates.ts`: captions that name a camera spot first, then images whose page facts tie them to one located place (building views before portraits: Jev `buildingVisible` > 0.7 and `peopleSubject` < 0.5), then several located places, then old photos, then the rest. Older first inside each step (page year, or a year in the caption). The older single-place images were already done, so this batch ran from 1950 to 2006.

| Measure                           | Count                                             |
| --------------------------------- | ------------------------------------------------- |
| Images described                  | 300 (285 photo, 13 postcard, 1 document, 1 other) |
| With at least one gazetteer place | 294                                               |
| With a camera point               | 22 (0 high, 5 medium, 17 low)                     |
| Era before 1950                   | 0                                                 |
| Colourised                        | 10                                                |
| Copies linked (`sameAs`)          | 1 by eye                                          |
| Gems                              | 19 (6 %)                                          |

### Spot checks (judged by hand)

| Image                         | Result                                                                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `bilder/kv84/byggetlp.jpg`    | Good, medium. The water tower stands left behind the power station (both OSM centres): camera west-northwest of it by the river.    |
| `bilder/hus/stadskv84.jpg`    | Good, medium. The bridge shows just left behind the town mill: camera south of the mill in the river bed, facing north.             |
| `bilder/hus/kyrkog03_ss1.jpg` | Plausible, low. The bell tower closes the view down Kyrkogatan; the street point is a midpoint, so the distance is a guess.         |
| `bilder/vyer/alven_061.jpg`   | Plausible, low. Church north-northeast and bridge north-northwest of Heikelska gården, as in the picture; the church looks farther. |
| `bilder/hus/mejeriet04.jpg`   | Rule held. The page ties it to the old dairy, but a Bangatan street sign is on the house, so no place was set.                      |

### What we learned

- Pages tie 98 % of these images to a located place, but only 7 % get a camera point: one located place is one landmark, and one landmark gives no direction.
- Tall landmarks give the direction: the water tower, the bell tower and the church made every medium camera. A queue that looks for them (Jev: tower visible) would yield more.
- Captions still clash with page facts now and then (a 1951 fact on a 1990s colour photo, 1973 vs 1959, 1984 vs 2007).
- Some high views (over Källbacken, along Mathesiusgatan) look taken from the water tower, but the caption does not say so; no camera was set.

## Batch 6 (#217, skill version 4)

10 batches of 20. New first step in the queue (`hasTwoLandmarkFix` in `describe-candidates.ts`): images whose page facts name two or more distinct located places, at least one a tall landmark (church, bell tower, water tower, Normen, Storbron, the power station), building views first. That queue held 151 pages and ran out after about 180 images; the last batch fell back to single-place 2006 photos (1 camera in 20), so the batch stopped at 200, not 300.

| Measure                           | Count                                  |
| --------------------------------- | -------------------------------------- |
| Images described                  | 200 (149 photo, 50 postcard, 1 other)  |
| With at least one gazetteer place | 196                                    |
| With a camera point               | 96 (0 high, 62 medium, 34 low)         |
| Era before 1950                   | 4                                      |
| Colourised                        | 2 (AI, no colour hint in the caption)  |
| Copies linked (`sameAs`)          | 1 byte copy, 2 by eye, 2 colour copies |
| Gems                              | 15 (7.5 %)                             |

Also: the two leads from #215 got low cameras on the water tower (`upp/mathesius_69.jpg` facing south down Mathesiusgatan, `bertlins/vattento_norr.jpg` facing north-northeast to Källbacken), both taken from high up with no other tall structure nearby; and `forsa/68stathuc.jpg`, `forsa/83stoppbc.jpg` now point to their black-and-white originals with `sameAs`.

### Spot checks (judged by hand)

| Image                           | Result                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `bilder/vyer/alven73.jpg`       | Good, medium. Church and water tower about 40° apart, as from the town mill: camera at the mill facing north-east.                     |
| `bilder/sjoskogs/KVALL.JPG`     | Good, medium. Bell tower 7° left of the church tower, as from the power station dam; the picture shows the same gap.                   |
| `bilder/hus/GRASTENS.JPG`       | Good, medium. The stone cellar wall in front and the bridge behind line up: camera at the cellar facing south-west.                    |
| `bilder/settpastan/..._016.jpg` | Plausible, low. Normen left and the bus station right, 40° apart, fit Sollefteågatan; the street point is a midpoint.                  |
| `vykort/lt/lt_b/LTBX115F.JPG`   | Rule held. Old view along the wooden bridge: the bell tower stands far right of the church, more than the OSM points allow; no camera. |

### What we learned

- Two located landmarks work: 48 % got a camera point (batch 5: 7 %), most of them medium.
- The queue is now dominated by the church-and-bridge postcard series (about 60 cards from four standard spots: south-west below the bridge, north-west across the water, the rapids upstream, the bridge itself).
- Views along the bridge towards the church always show the bell tower 15–25° right of the church tower, while the OSM points put them almost in line from there. Either the old bridge met the shore further south or one point is off; those views got no camera.
- Pages with many images (the Willman trucks, the 2019 bridge works, Sett på sta'n 1982) keep returning one image per run and give few cameras.
