# People

Pages name the same person in many ways ("Johan Adolf Lybeck", "J. A. Lybeck", "Farbror Lybeck"). `people:build` (part of `pnpm data:rebuild`, offline) merges these mentions into one entry per person, the way `entities:build` does for places.

- Output: `data/entities/people.json` (`PersonEntity`: id, name, aliases, years, roles, pages) and `data/entities/people-review.json` (`PersonReview`: suspected duplicates that were not merged).
- Code: `apps/crawler/src/entities/people.ts` (merge rules), `people-output.ts` (entities and review), `person-names.ts` (name rules).

## Merge rules

Merges only on evidence, so that two people are never joined by a guess:

1. **Same name.** Mentions with the same name are one person, unless their birth or death years differ by more than a year. Then they are split ("Josef Herler 1830–1899" and "Josef Herler 1886–1968"). "d.ä.", "d.y." and "jr" are dropped from the name, since the years tell those people apart.
2. **Alternate names.** A page that gives "J. A. Lybeck" as an alternate name of "Johan Adolf Lybeck" joins the two.
3. **Same life.** Same surname, fitting given names and the same birth and death years: "Petter Lybeck 1801–1836" is "Petter Abraham Lybeck 1801–1836".
4. **By hand.** `data/sources/person-merges.json` (`PersonMerge`), see below.

Guards:

- Never merged: names without a given name or with a title ("Lybeck", "Fru Ström", "Gumman Lybeck"), and groups whose years differ.
- A merge never joins two spelled-out names with the same surname whose given names do not fit ("Johan" and "Josef Lybeck"), so a shared short form like "J. Lybeck" cannot chain two people together. Only the two names a page itself links may differ in spelling ("Paul Werner" and "Paul Verner Lybeck").
- When one name belongs to several dated people, its mentions without years could be any of them. They stay a separate, undated entry (e.g. `zacharias-topelius`) and never merge on their own.

## Review list

- `initials-match`: a name with initials fits one or more spelled-out names ("A. W. Stenfors" fits "Alfred Wilhelm Stenfors"). "P. A. Lybeck" could be Petter August or Petter Abraham, so these are never merged automatically.
- `same-name-different-years`: one name is used for several people, so it was split by years.

## Merging by hand

Add an entry to `data/sources/person-merges.json` and run `pnpm data:rebuild`:

```json
[
  { "names": ["A. W. Stenfors", "Alfred Wilhelm Stenfors"] },
  {
    "names": ["Zacharias Topelius (utan år)", "Zacharias Topelius (f. 1818)"],
    "note": "Undated mentions are the writer."
  }
]
```

When a name is several people, pick one with `(f. 1838)` or `(d. 1899)`, or `(utan år)` for its mentions without years. `(f. 1626, d. 1683)` picks the one with both years when another has only one of them (#309). The build stops with an error when a name matches no one or more than one person.

## Not the same person

`data:audit` lists pairs that may be one person (`maybe-same-person`). When a pair is checked against the pages and found to be two people, add it to `data/sources/person-not-same.json` (`PersonNotSame`: two ids from `data/entities/people.json` and a `note` in our own words) so the audit stops listing it. An id that no longer exists shows up as `not-same-unknown-id`.

## Derived files in CI

CI's `check` job runs `pnpm data:rebuild` and fails if anything in `data/` changes. After editing any source in `data/` (pages, `sources/`, `frontier.jsonl`, image scenes), run `pnpm data:rebuild` and commit the result. The build reads page files in sorted order, so the result is the same on every machine.
