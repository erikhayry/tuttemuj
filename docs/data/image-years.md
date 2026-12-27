# Image-fact years: how often are they wrong?

Check of `images[].year` in `data/pages/**.json` (issue #133, follows #100). Done 2026-12-24 from the page files and the cached HTML text only. No images were fetched.

## Result

- **1 of 40 sampled years is wrong (2.5 %).** Below the 10 % bar, so the extract skill is not changed.
- 7 859 image facts in all, 4 491 of them with a year (57 %).
- Sample: 40 facts picked at random (fixed seed) from all facts with a year. For each, the page text around `[bild n]` was read.

| Where the year comes from                                                                                                               | Count | Verdict   |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----: | --------- |
| The caption or photo credit dates the image ("Foto: … 2005", drawing dated, postcard stamp)                                             |    25 | right     |
| The page title or a section heading dates the whole photo set (e.g. "the ice break-up of 10 April 2024", "a photo walk in summer 1973") |    12 | right     |
| A news photo with no own date, given the year of the news article it belongs to                                                         |     2 | plausible |
| A section heading that is the **date the photo was added to the site**, not when it was taken                                           |     1 | wrong     |

None of the 40 years belonged to something else in the same paragraph (a build year, an event). The skill's "only when stated" rule holds well for captions.

## The common mistake

The site groups later additions under date headings ("December 2024", "(Inf. 2024-12-12)"). When a caption has no year of its own, the extractor can take the heading's year, but that is the year the owner **posted** the photo. It is often an old photo sent in by a reader.

- Wrong case: <https://www.nykarlebyvyer.nu/sidor/texter/prosa/op/vattento.htm>, image 34 has year 2024. The caption talks about past owners of the houses in the picture and credits a local photographer; the 2024 is only the heading for when it was added. The year should be left out.

The same risk sits in the 12 page-level cases: they were all right here, because the page itself is about one dated event or photo walk. A heading that names a date of posting is not the same thing.

## The 1902 case from the image pilot (#100)

The pilot saw 1902 on a clearly modern photo. All 8 facts with year 1902 were checked: each has 1902 in its caption, page title or a date written on the postcard. So the year text is right for those images. If the pilot's picture was modern, the likely cause is that the **image number** points at the wrong picture (a `[bild n]` index that does not match the image list the pilot used), not the year rule. That is a separate check (see follow-up).

## Suggested wording (applied in extraction version 5, #363)

If the owner wants to close the gap anyway, add to the `year` rule in `.claude/skills/extract-pages/SKILL.md`:

> A date heading or "(Inf. …)" note that only says when the photo was added to the site is not the year of the image.

This would need a skill version bump (see CLAUDE.md). The error rate does not call for a re-extract.
