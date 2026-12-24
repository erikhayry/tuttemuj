# Places

`entities:build` (part of `pnpm data:rebuild`, offline) merges page mentions and gazetteer entries into one entry per real-world place: `data/entities/places.json` (`PlaceEntity`) and `places-review.json` (`PlaceReview`). Code: `apps/crawler/src/entities/places.ts` (merge rules), `place-years.ts` (building years).

## Built and demolished years

A place has `buildingYears` when at least one page states a year. It gives one answer per place, for the 3D historic mode and the game ("what stood here in 1900?"). The rule is a default that the owner may change.

- `claims`: every stated year, with `field` (`built` or `demolished`), `year`, `circa`, `evidence` (our own words) and `sourceUrl`. Nothing is thrown away.
- `built`: the earliest non-circa claim that is not a rebuild or extension, else the earliest circa one. A claim is a rebuild when the first clause of its evidence (up to `;`) says so ("återuppförd", "ombyggd", "tillbyggd", "renoverad"…). If every claim is a rebuild, `built` is left out.
- `demolished`: the latest claim.
- `conflict`: `true` when the claims for one field are more than 5 years apart. Rebuild claims count too.

A claim goes to one place only: the one the page's place name matches, else the first of its alternate names that matches. It is dropped when only the address matched (the year is about the building, not the square it stood on).

Show the `sourceUrl` of the answer with it, and treat a `conflict` place as uncertain.
