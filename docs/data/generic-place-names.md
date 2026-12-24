# Generic place names (#114)

Do generic names like "kyrkan", "torget" or "seminariet" join different real places into one entity?

**Short answer: rarely.** The page extractor already writes the specific name ("Jeppo kyrka", "Kovjoki station", "Södra tullhuset") and keeps the generic word only as an alternate name. The risk is that alternate: it matched the town's generic gazetteer entry as well, so the page joined both places. A small rule now stops that (see [Fix](#fix)). No mention of a bare "kyrkan" on a page about another parish turned up.

## Method

1. Took every generic name in `data/derived/top-places.json` (it lists 50 places, not 100) and a few more generic gazetteer names.
2. Collected every place mention in `data/pages` whose name or alternate name is that word.
3. Sampled 15 per name at random (fixed seed) and classified each from the page title, URL, the mention's description and the other places on the page. No page text was read beyond our own extracted fields.
4. Also scanned **all** mentions of each name for other towns or villages (Jeppo, Munsala, Kovjoki, Jakobstad, Vasa…) in the title or description, and checked every hit.

## Results per name

"Mentions" = mentions whose name or alternate is the word. The split is from the 15-sample, then corrected with the full keyword scan.

| Name                          | Mentions | Split                                                                                                                                   | Notes                                                                                                                                |
| ----------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| kyrkan                        | 413      | 100% Nykarleby kyrka                                                                                                                    | Specific churches come as "Munsala kyrka" etc. Some old maps show the earlier church on the same site; it is one place.              |
| seminariet                    | 499      | 100% Nykarleby seminarium; about 60% the building or grounds, 25% the institution, 15% unclear                                          | The building/institution split doesn't affect the pin (same place).                                                                  |
| torget                        | 583      | about 99% Nykarleby torg; 1 page probably Jakobstad's square; 3 unclear (Munsala and Jeppo tar-trade pages, a Forsby–Ytterjeppo outing) | 1806 maps show the square before the 1858 fire; that is merged on purpose (`place-merges.json`).                                     |
| rådhuset                      | 318      | 100% Nykarleby rådhus; about 20% the old 1736 town hall (Forshæll 1784, Topelius)                                                       | Old and new town halls stand in different places. Splitting them by date is v2 work.                                                 |
| kraftverket                   | 185      | 100% Nykarleby kraftverk (1926 building and later station on the same site)                                                             | "Joupers damm" with the alternate "Kraftverket" is a separate dam.                                                                   |
| apoteket                      | 115      | 100% Nykarleby apotek; about 10% the pharmacy after its 1980 move to Torghuset                                                          | The old building on Kyrkogatan burned in 1995. Location depends on the year.                                                         |
| sjukhuset                     | 54       | 100% Nykarleby sjukhus                                                                                                                  |                                                                                                                                      |
| vattentornet                  | 127      | 100% Nykarleby vattentorn                                                                                                               | `nykarleby vattentorn` is a separate gazetteer entry: a duplicate, not a wrong join.                                                 |
| tullhuset                     | 10       | 40% Norra tullhuset (museum); 20% another building (Södra tullhuset, the 1856–1922 customs office); 40% unclear                         | **A real split.** "Södra tullhuset" had the alternate "tullhuset" and joined the northern customs house. Fixed; the rest in round 3. |
| järnvägsstationen / stationen | 40 / 10  | 100% Nykarleby station in the sample; 2 pages in the full set were Kovjoki station                                                      | **Wrong joins**: "Kovjoki station" with the alternate "stationen". Fixed.                                                            |
| mejeriet                      | 55       | 98% Nykarleby dairy; 1 page Kovjoki mejeri                                                                                              | **Wrong join**: "Kovjoki mejeri" with the alternate "Mejeriet". Fixed.                                                               |
| prästgården                   | 52       | about 87% Nykarleby prästgård (Jeansborg/Prostgården); 13% unclear (a Munsala–Nykarleby history page, Kemijärvi evacuees)               | Jeansborg, Prostgården and Kyrkoherdebolet are separate gazetteer entries for one vicarage: duplicates.                              |
| klockstapeln                  | 113      | about 99% Nykarleby bell tower; 1 unclear (a page about Munsala's poor-box figure)                                                      |                                                                                                                                      |
| bron                          | 45       | 100% Storbron (most come in as "Storbron"/"Stora bron")                                                                                 | A bare "bron" is not in the gazetteer, so it does not join anything.                                                                 |
| skolan, kvarnen               | 4, 12    | Nykarleby (1651/1760 maps; Stadskvarnen)                                                                                                | Too few to matter.                                                                                                                   |

## Fix

Built in this PR:

- **`data/sources/generic-place-names.json`** lists generic words (kyrkan, torget, mejeriet, stationen, tullhuset…).
- **`apps/crawler/src/entities/generic-names.ts`**: if a mention's own name names another village ("Kovjoki station", "Jeppo kyrka", "Munsala prästgård") or one side of town ("Södra tullhuset"), its generic alternates are ignored. The village list comes from the gazetteer's `village` entries, except Nykarleby.
- `resolvePlaces` takes the list; `entities:build` loads it.

Rebuild (`pnpm data:rebuild`):

|                                   | Before | After                 |
| --------------------------------- | ------ | --------------------- |
| Places                            | 5899   | 5899                  |
| Located places                    | 410    | 410                   |
| Page–place pins on located places | 20377  | 20373 (−4, all wrong) |
| Pages with at least one pin       | 5796   | 5796 (none lost)      |
| Review items                      | 1049   | 1046                  |

The 4 pins removed: Kovjoki station ×2 and Kovjoki mejeri (no longer on the town station or dairy), and Södra tullhuset (no longer on the museum).

### Rejected: the mention's own name always wins

The first try ignored **all** alternates when the mention's own name matched. It removed 1094 pins and left 47 pages with no pin, mostly because the gazetteer still has duplicate entries ("nykarleby vattentorn" and "vattentornet", "seminariets huvudbyggnad" and "seminariet", "jeansborg" and "prästgården"). With those, the alternate is the only link to the located entry. Ignoring only _generic_ alternates, and only for village or side qualifiers, removes the wrong joins without those losses.

### Not fixed

- **Time splits** (old and new rådhus, apotek before and after 1980): same name, different spot by year. Needs dated locations, not name matching.
- ~~One-page outliers~~: per-page exclusions now exist (round 3, below). The "Jakobstad square" page (`torgfolk.htm`) turned out to be Nykarleby's square: the page says the book caption is wrong. It stays on `torget`.
- ~~Duplicate gazetteer entries~~: merged in round 3 where the pins agree.

## Round 3 (#135)

**Per-page exclusions.** `data/sources/place-exclusions.json` (`PlaceExclusion`: `{ pageUrl, placeName, reason }`) stops one page from joining one place. `entities:build` passes it to `resolvePlaces`; any gazetteer name of a merged place works.

**Tullhuset.** The customs office of 1856–1922 is `tullkammaren` (merged with `nykarleby sjötullkammare`), not Norra tullhuset. Of the bare "tullhuset" mentions on the museum, 5 are excluded: the customs-office page (`tulluppb`), one about the southern customs house (`41triv01`), a toll house between Vörå and Övervetil (`vora_vetil`) and 2 unclear (`nkby_edc`, `olsong`). Kept: `kuddnas` (built about 1817 at the northern gate), `enstran2`, `1806ho-1`.

**Merged** (`place-merges.json`, checked against the pages): prästgården + prostgården, kyrkoherdebolet, nykarleby prostgård, jeansborgs prästgård; seminariet + seminariets huvudbyggnad, seminariehuset; nykarleby järnvägsstation + nya järnvägsstationen; trädgårdsmästarbostäderna; juthbacka/värnamo kvarn; granbergs kafé/café; carleborgsskolan + högstadieskolan; nykarleby gymnasium + samlyceet; kuddnäs + Topelius barndomshem; kristliga folkhögskolan + kredu; liljedahls affärshus + liljedahls; majniemi + majniemistugan, topelius sommarstuga; kafé panorama + panorama.

**Not merged: both have pins.**

| Entries                                       | Distance    | Why                                                                                                                                                                                                                                              |
| --------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| vattentornet / nykarleby vattentorn           | about 8 m   | Same tower. Owner: drop one pin, then merge.                                                                                                                                                                                                     |
| samskolan / nykarleby samskola                | about 7 m   | Same school. Owner: drop one pin, then merge.                                                                                                                                                                                                    |
| prästgården / jeansborg                       | about 210 m | Pages use Jeansborg for the vicarage and the estate. Owner: which pin is the house?                                                                                                                                                              |
| järnvägsstationen / nykarleby järnvägsstation | about 400 m | A real split: "järnvägsstationen" is mostly the narrow-gauge station (1899–1916, Bangatan), the other the 1949 station. "gamla stationshuset" (unpinned) is the old one too. Owner: check the `järnvägsstationen` pin, which is not at Bangatan. |

**Kept apart:** berget (Olga Kjellman's property at Andrasjön) and sockenstuguberget; kafé panorama and vattentornet (the café is in the tower); the 1984 power plant stays on `kraftverket` (same site and pin as the 1926 one).

Rebuild: pins on located places 20373 → 20446 (+79, −6: 5 tullhuset, 1 majniemi), pages with a pin 5796 → 5807, places 5899 → 5881, review items 1046 → 1012.
