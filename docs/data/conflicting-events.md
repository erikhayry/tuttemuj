# Events where pages disagree

Some events are told differently on different pages: another day, another year, or another account of what happened. The app and the game must not state one page's version as fact. This doc lists what we found (#154) and how the app should show it.

The reviewed list is in `data/derived/event-conflicts.json` (schema `EventConflicts` in `packages/schema/src/event-conflict.ts`). Candidates for review come from `pnpm --filter @tuttemuj/crawler events:conflict-candidates` (#168), which writes `.cache/event-conflicts/candidates.json` (gitignored, schema `EventConflictCandidates`). The builder never writes the app file.

## Method

The builder (`apps/crawler/src/conflicts/`, first a scratch script in #154) reads every event in `data/pages/**.json`. Each page group (`data/entities/page-groups.json`) counts once: an English copy is mapped to its Swedish primary.

1. **Type** each event from its title words: fire (`brinner`, `brand…`), built (`byggs`, `uppförs`), demolished (`rivs`), founded (`grundas`, `bildas`), inaugurated (`invigs`), opened, closed, moved, sold, battle, born, died. Untyped and undated events are skipped. Titles with `efter`, `före`, `minne…` are skipped ("Stadsplan efter branden" is a later event), and so are dates whose text is a span ("1864–65").
2. **Group** by type + subject: the place entities of the event (`data/entities/places.json`), or the person entities for born/died. Fires with no place, or named "stadsbranden", go to one town bucket.
3. **Cluster** each group by year, at most ±1 year apart.
4. **Flag** a cluster when two or more pages state a different year, or a different month or day within the most common year. Only fields that both pages state count: "1858" and "12 januari 1858" agree. Circa dates and spans are left out.
5. **Merge** clusters of one type and about the same year that share half their pages (the 1858 fire shows up under the church, the square, the town hall…), then rank by number of pages.
6. **Build stages** (#168): years one apart are one event, not a conflict, when the earlier year's titles all say "started" (`börjar`, `inleds`, `byggstart`…) or the later year's all say "finished" (`färdig`, `blir klar`…), or (built, demolished, moved, sold) a page states a span covering both years ("1925–26"). These groups go to `stageGroups` in the candidates file, so the rule can be checked.

## Counts

|                                                 |                                                                                           |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Events in page files                            | 14 656                                                                                    |
| Typed and dated events used                     | 4 053                                                                                     |
| Flagged groups                                  | 101                                                                                       |
| …by field                                       | year 68, month 17, day 16                                                                 |
| …by type                                        | built 24, opened 15, fire 15, founded 10, died 9, sold 7, moved 6, inaugurated 6, other 9 |
| Top groups reviewed by hand                     | 21                                                                                        |
| Real date conflicts in those                    | 13                                                                                        |
| "What happened" conflicts found while reviewing | 2                                                                                         |
| False positives in those                        | 8                                                                                         |

The false positives are of three kinds:

- **Stages, not conflicts (5):** building started one year and finished the next (kraftverket 1925–26, Normalskolan 1906–07, vattentornet 1963–64, ångbåtsbryggan 1864–65), or sold one year and moved the next (Majniemi 1877/1878). #142 (built/demolished years) needs a rule for this.
- **Two different events in one group (2):** the battle at Nykarleby (24 June 1808) and the battle at Juthas (13 September 1808) share place entities.
- **Duplicate (1):** Granholms gård is the 1858 fire again.

So about 6 in 10 flagged groups are real.

## Review of the builder's candidates (#168)

The builder run on 2026-12-24: 4 739 event rows → 120 flagged groups → 20 dropped as build stages → 100 candidates (year 64, month 16, day 20). All 100 were reviewed by hand against the page files.

|                                       |     |
| ------------------------------------- | --- |
| Real conflicts already in the file    | 11  |
| New real conflicts, added to the file | 41  |
| Duplicates of a real one (1858 fire…) | 5   |
| False hits                            | 43  |
| …two different events in one group    | 32  |
| …stages the rule missed               | 11  |

False-hit rate after the build-stage rule: 43 of 100. The file now holds 56 conflicts (54 date, 2 "what").

The stage rule drops two conflicts that #154 judged real: the church (1708 or 1709) and the harbour move (1863 or 1864), because some page gives a span covering both years. They stay in the file. Most remaining false hits are different events that share a place (other sales of Kuddnäs, other moves into the town hall) or a fuzzy title match.

## The reviewed conflicts

In our own words. Each line is one version and the pages that state it (paths under `https://www.nykarlebyvyer.nu/sidor/`).

1. **Stadsbranden 1858, date.** 25 pages say 12 January, 9 say 13 January: the fire burned through the night between them. Two pages are odd ones out: one says "a February day" (`texter/prosa/op/juthbasem72.html`), one says 13 June (`texter/prosa/diverse/kuddurta.htm`).
2. **Stadsbranden 1858, the town hall.** Four pages say rådhuset burned (`minnesst/radhuslo.htm`, `texter/bidrag/pensarla/fataljeu.htm`, `texter/prosa/diverse/kuddurta.htm`, `texter/prosa/wichmanv/branden.htm`). Two card-index pages say it was one of the few buildings that survived (`kortindi/JH/JH_P/Jhph001s.htm`, `kortindi/LR/LR_E/LRE----S.HTM`).
3. **Stadsbranden 1858, where it began.** One page says in the stable of merchant Granholm's yard (`texter/prosa/hedstrom/aterblic.htm`), another in merchant Westlin's yard (`texter/prosa/wichmanv/branden.htm`).
4. **The church is built.** 31 pages say 1708; two say 1709 (`texter/prosa/jt/stadobygd61.html`; `texter/prosa/hedstrom/kyrkaneh.htm`, which may mean the tower).
5. **The trivial school is founded.** 10 pages say 1640; one says 1641 (`texter/prosa/huldenjj/manomed/nykarljj.htm`).
6. **The trivial school moves to Vasa.** 11 pages say 1684 (two say January 1684); one says 1683 (`texter/prosa/akerblom/diverse/wichrece.htm`).
7. **Storbron is inaugurated.** Four pages say 11 September 1817; one says 15 September (`texter/prosa/birck/ii/spobebyg.htm`).
8. **The harbour moves to Andra sjön.** Five pages say 1864; one says 1863 (`texter/prosa/op/nyhamn.htm`).
9. **Normalskolan starts.** Four pages say 1 October 1875; one says 4 October (`texter/prosa/op/normen60.htm`).
10. **Zacharias Topelius dies.** Four pages say 12 March 1898; one says 13 March (`texter/prosa/jt/topefest_18.html`).
11. **R. R. Eklund is born.** Five pages say 1895 (three: 21 April 1895); one says 1896 (`texter/pers/eklund_rr_tema_hbl_46.html`).
12. **The railway opens.** Four pages say 4 December 1899; one says it opened provisionally on 14 December (`texter/fakta/fakta01.htm`). Passenger traffic from 3 July 1899 is an earlier stage, not counted.
13. **The railway is sold.** Two pages say 28 July 1916; one says 29 July (`texter/fakta/fakta01.htm`).
14. **Kuddnäs opens as a museum.** Two pages say 24 June 1934 (midsummer day); three say 25 June (`texter/prosa/diverse/kuddurta.htm`, `texter/prosa/schalins/divss/kuddhist.htm`, …).
15. **The old pharmacy burns, 1995.** Two pages say 27 November; others say the night of 3–4 December, 4 December or 5 December (`texter/fakta/fakta01.htm`, `kortindi/2225/2225_10F.html`, `texter/prosa/konsten/sjukhemm.html`, …).

The full source lists are in the JSON. Spot checks against the cached text confirm the odd ones out are what the pages say, not extraction slips.

## How the app should show a conflict

- **Never pick a winner.** Show every version, each with its link(s). Most-cited first, but no "correct" label: the site is the authority, and even the majority can copy one mistake.
- **Date conflicts:** join the dates: "12 eller 13 januari 1858 – källorna säger olika". When `overnight` is true: "natten mellan 12 och 13 januari 1858". More than two versions: "1858 (källorna anger olika datum)" and a list.
- **What conflicts:** "Källorna säger olika:" and one line per `claim`, each with its links.
- **Game:** never ask a quiz question whose answer is a conflicting fact. If a conflict is the topic, the right answer is "källorna säger olika".
- UI text comes from the message catalog; the JSON carries only ids, dates, our short claims and URLs.

## Data model

`data/derived/event-conflicts.json`, decoded with `EventConflicts`:

- `reviewedAt`: when a person last checked the list.
- `conflicts[]`: `id`, `title` (our words), `about` (`date` | `what`), `overnight`, `placeIds`, `personIds`, `versions[]`.
- `versions[]`: `date` (a `HistoricalDate`) or `claim` (our words), and `sourceUrls` (at least one).

The file is hand-reviewed, not generated: the raw heuristic has too many false hits (43 %) to show users. Run the builder after a large extract batch and review only candidates whose URLs are not in the file yet.
