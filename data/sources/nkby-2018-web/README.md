# Hand-picked images from 2018

`picks.json` lists places and, for each, pages and an image that the owner picked by hand from
nykarlebyvyer.nu. The images are **references for what makes an image interesting** (#85).

Converted from [erikhayry/nkby-2018-web `data/locales.json`](https://github.com/erikhayry/nkby-2018-web/blob/9348c0f2e26ce873e2b7bb4f38743475c4eb9dcf/data/locales.json)
(commit `9348c0f`):

- Page and image addresses are today's `https://www.nykarlebyvyer.nu` ones, from `data/frontier.jsonl`.
- The old image paths do not resolve as written, so an image is matched by file name: on its own page,
  or else the only image on the site with that name. When neither works, the old path is kept in
  `unmatchedImage`.
- Only addresses, page titles, place names and positions are stored. No images and no page text.

## How to read it

- A picked image is a good example. An image that was not picked is **not** a bad example.
- The picks were tied to places, so buildings are over-represented.
- `position` is as stored in 2018 and probably geocoded, like `../nkby-2018`. Nothing reads it
  yet: check it before using it as a place's coordinates.
