# Long pages: did the extraction miss facts?

Issue #98, part of #97. Checked 2026-12-24 on 7,540 analysed content pages (empty and menu pages and the sitemap skipped).

## Verdict

**Yes, re-extract the long pages, in parts.** The number of facts stops growing at about 40 per page, however long the page is. A 250,000-character page gets about as many facts as a 20,000-character one. Facts are missing from the whole page, a bit more from the second half.

- Worth it: the 216 pages over 40,000 characters (16.1 M characters, about 4 M tokens to re-read).
- Most of the gain: 131 articles and 36 lists (newspaper notices, school registers). The 49 stories (memoirs, novels) gain less: a novel rightly has few facts.
- Not worth it: pages under about 10,000 characters. Their facts track their length.

## Method

A throwaway script (not committed) ran over every `data/pages/**.json`:

1. Rebuilt the text the extractor reads (`parsePage` → title + `markedText`, as `prepareBatch` in `apps/crawler/src/extract/extract.ts` does) from `.cache/pages`.
2. Counted facts: people + places + events + events with a date.
3. Split the text into quarters and measured **year recall**: of the distinct years (1500–2029) written in that quarter, the share that appear anywhere in the page file (people, places, events, summary). A year is a rough stand-in for a fact. It overcounts (years of non-Nykarleby facts, which may be dropped on purpose), so compare the numbers with each other, not with 1.0.
4. By hand, for the 6 longest content pages: the 25 most frequent multi-word names (two capitalised words in a row) in each half of the text, and how many are missing from the page file.

## Numbers

| Text length (chars) | Pages | Median facts | Median chars per fact | Year recall Q1/Q2/Q3/Q4 |
| ------------------- | ----: | -----------: | --------------------: | ----------------------- |
| < 2,000             | 3,398 |            5 |                   127 | 0.83/0.70/0.62/0.28     |
| 2,000–5,000         | 1,856 |           12 |                   255 | 0.76/0.56/0.56/0.35     |
| 5,000–10,000        | 1,143 |           18 |                   373 | 0.67/0.51/0.50/0.35     |
| 10,000–20,000       |   593 |           28 |                   513 | 0.55/0.46/0.47/0.34     |
| 20,000–40,000       |   334 |           35 |                   778 | 0.44/0.42/0.41/0.32     |
| 40,000–80,000       |   165 |           39 |                 1,313 | 0.37/0.35/0.30/0.27     |
| ≥ 80,000            |    51 |           39 |                 3,798 | 0.27/0.24/0.23/0.25     |

- Median facts flatten at 35–39 above 20,000 characters, while text doubles and doubles again.
- Year recall falls with length in every quarter, not only the last. The low Q4 on short pages is footers and copyright years, not missed facts.
- Pages over 40,000 characters with fewer than 20 facts: 52 (27 stories, 20 articles, 5 lists).

## Hand check: 6 longest content pages

| Page                                                         |   Chars | Facts in file | Top names missing, 1st half | Top names missing, 2nd half | Years missing, 2nd half |
| ------------------------------------------------------------ | ------: | ------------: | --------------------------: | --------------------------: | ----------------------: |
| prosa/schantzh/semi/elevmatrikel (school register 1873–1957) | 540,584 |             8 |                           – |                    25 of 25 |              114 of 118 |
| prosa/fa/fa1901_ (emigrant-paper notices 1901–1935)          | 318,660 |            15 |                           – |                    24 of 25 |                43 of 43 |
| prosa/diverse/nykra (boatyard articles)                      | 278,998 |            46 |                    14 of 25 |                    18 of 25 |                22 of 34 |
| prosa/diverse/lepu00 (water-supply articles)                 | 271,939 |            61 |                    13 of 25 |                    18 of 25 |                18 of 28 |
| prosa/diverse/livetsdebkred (memoir year by year)            | 258,653 |           108 |                    15 of 25 |                    23 of 25 |                20 of 39 |
| prosa/op/flaggstang (newspaper notices 1884–1949)            | 199,619 |            19 |                           – |                    25 of 25 |                44 of 48 |

What this shows:

- **Lists** (register, notices) were summarised, not extracted: 5–8 people for hundreds of entries. The summary is good, the facts are almost all missing.
- **Articles and memoirs** have facts from all through the page, but people who come up again and again are missing (e.g. a person named 24 times in the second half of `nykra`, the water company in `lepu00` named over 40 times). The second half misses more than the first (18–23 vs 13–15 of the top 25 names).
- Some of the "missing" names are newspaper titles or outside Finland (New York, Iron Mountain). Those may stay out; Nykarleby people and places should not.

## The 30 longest pages

| Page                                               |   Chars | People/places/events/dated | Facts | Chars per fact | Year recall Q1/Q2/Q3/Q4 |
| -------------------------------------------------- | ------: | -------------------------: | ----: | -------------: | ----------------------- |
| sidor/texter/prosa/schantzh/semi/elevmatrikel.html | 540,669 |                    7/1/0/0 |     8 |         67,584 | 0.04/0.03/0.04/0.03     |
| sidor/texter/prosa/fa/fa1901_.html                 | 318,729 |                    5/4/3/3 |    15 |         21,249 | 0.09/0.08/0.00/0.00     |
| sidor/texter/prosa/diverse/nykra.html              | 279,064 |                   22/8/8/8 |    46 |          6,067 | 0.39/0.42/0.29/0.33     |
| sidor/texter/prosa/diverse/lepu00.html             | 271,999 |                  21/24/8/8 |    61 |          4,459 | 0.41/0.29/0.36/0.25     |
| sidor/texter/prosa/diverse/livetsdebkred.htm       | 258,730 |                27/49/16/16 |   108 |          2,396 | 0.56/0.83/0.65/0.30     |
| sidor/texter/prosa/jt/nykofrys.html                | 200,597 |                    8/6/6/6 |    26 |          7,715 | 0.15/0.18/0.15/0.17     |
| sidor/texter/prosa/op/flaggstang.html              | 199,647 |                    5/9/5/5 |    24 |          8,319 | 0.11/0.14/0.07/0.08     |
| sidor/texter/prosa/jt/farmfrys.html                | 193,969 |                   9/10/9/9 |    37 |          5,242 | 0.24/0.00/0.21/0.20     |
| sidor/texter/prosa/diverse/helsingkallan.html      | 179,071 |                   10/3/8/8 |    29 |          6,175 | 0.17/0.32/0.17/0.35     |
| sidor/texter/prosa/wikmana/ving/02ving.html        | 175,976 |                    1/0/0/0 |     1 |        175,976 | 0.00/0.00/0.00/0.00     |
| sidor/texter/diverse/aurora_heikel.html            | 170,132 |                   13/5/4/4 |    26 |          6,544 | 0.13/0.05/0.05/0.07     |
| sidor/texter/diverse/wilkman.html                  | 168,090 |                58/77/15/15 |   165 |          1,019 | 0.65/0.67/0.57/0.61     |
| sidor/texter/prosa/hagfors/semi/17semima.htm       | 153,895 |                    7/4/1/1 |    13 |         11,838 | 0.17/0.15/0.15/0.15     |
| sidor/litterat/nylitter.htm                        | 149,871 |                57/32/22/22 |   133 |          1,127 | 0.44/0.46/0.41/0.48     |
| sidor/texter/prosa/eklundb/01inledning.html        | 144,245 |                    5/0/0/0 |     5 |         28,849 | 0.00/0.00/0.00/0.00     |
| sidor/texter/prosa/op/djupsten.html                | 135,118 |                  32/14/7/7 |    60 |          2,252 | 0.21/0.13/0.00/0.08     |
| sidor/texter/prosa/op/1929.html                    | 129,453 |                  25/23/8/8 |    64 |          2,023 | 0.20/0.27/0.21/0.14     |
| sidor/texter/diverse/teledagb.htm                  | 127,791 |                  36/13/6/6 |    61 |          2,095 | 0.17/0.00/0.20/0.25     |
| sidor/texter/prosa/eklundb/14.html                 | 127,759 |                    7/5/0/0 |    12 |         10,647 | 0.00/0.00/–/0.00        |
| sidor/texter/prosa/diverse/kotka_nyheter.html      | 125,750 |                41/31/18/18 |   108 |          1,164 | 0.51/0.48/0.44/0.59     |
| sidor/texter/prosa/backmanw/lassi/a005-.htm        | 124,749 |                  39/23/6/6 |    74 |          1,686 | 0.29/0.30/0.30/0.31     |
| sidor/texter/prosa/diverse/alladessadagar.html     | 124,661 |                30/33/11/11 |    85 |          1,467 | 0.57/0.45/0.50/0.62     |
| sidor/texter/prosa/diverse/gamble.html             | 123,476 |                32/17/12/12 |    73 |          1,691 | 0.46/0.66/0.58/0.44     |
| sidor/texter/prosa/diverse/pedamatr.htm            | 123,349 |                   15/1/3/3 |    22 |          5,607 | 0.10/0.14/0.08/0.19     |
| sidor/texter/brev/hilda_olsons_brev.html           | 122,813 |                  19/11/7/7 |    44 |          2,791 | 0.20/0.14/0.17/0.14     |
| sidor/texter/prosa/birck/boende/botext.htm         | 122,142 |                590/135/2/2 |   729 |            168 | 0.97/0.96/0.96/0.83     |
| sidor/texter/prosa/hagfors/dagens/01inledn.htm     | 120,392 |                    1/0/0/0 |     1 |        120,392 | 0.00/0.00/0.00/0.50     |
| sidor/texter/prosa/backmanw/back/03back.htm        | 108,702 |                  31/18/8/8 |    65 |          1,672 | 0.31/0.27/0.31/0.22     |
| sidor/texter/prosa/astromm/hagfors/025semin.htm    | 106,857 |                 17/6/12/12 |    47 |          2,274 | 0.33/0.26/0.24/0.44     |
| sidor/texter/prosa/op/1923_1.html                  | 106,353 |                  25/19/6/6 |    56 |          1,899 | 0.08/0.21/0.14/0.38     |

## Most text per fact (pages over 3,000 chars)

Most are chapters of novels or memoirs (`wikmana`, `lybeckm`, `knapeev`), where few facts is right. The lists among them (`elevmatrikel`, `fa1901_`, `innehavh`, `282dimi`) are real misses.

| Page                                               |   Chars | People/places/events/dated | Facts | Chars per fact | Year recall Q1/Q2/Q3/Q4 |
| -------------------------------------------------- | ------: | -------------------------: | ----: | -------------: | ----------------------- |
| sidor/texter/prosa/wikmana/ving/02ving.html        | 175,976 |                    1/0/0/0 |     1 |        175,976 | 0.00/0.00/0.00/0.00     |
| sidor/texter/prosa/hagfors/dagens/01inledn.htm     | 120,392 |                    1/0/0/0 |     1 |        120,392 | 0.00/0.00/0.00/0.50     |
| sidor/texter/prosa/wikmana/ogat/03ogat.html        |  71,680 |                    1/0/0/0 |     1 |         71,680 | 1.00/0.00/–/0.00        |
| sidor/texter/prosa/schantzh/semi/elevmatrikel.html | 540,669 |                    7/1/0/0 |     8 |         67,584 | 0.04/0.03/0.04/0.03     |
| sidor/texter/prosa/folkis50/03folkis.htm           |  63,441 |                    0/1/0/0 |     1 |         63,441 | 0.25/0.10/0.12/0.01     |
| sidor/texter/prosa/lybeckm/margit/01margit.htm     |  50,351 |                    1/0/0/0 |     1 |         50,351 | –/0.00/0.00/0.50        |
| sidor/texter/prosa/gram/kortmedv.htm               |  48,089 |                    1/0/0/0 |     1 |         48,089 | 0.07/0.00/0.00/0.02     |
| sidor/texter/prosa/lybeckm/margit/08margit.htm     |  42,311 |                    1/0/0/0 |     1 |         42,311 | 0.00/–/0.00/0.50        |
| sidor/texter/prosa/hagfors/dagens/02forts.htm      |  38,791 |                    1/0/0/0 |     1 |         38,791 | –/–/–/0.50              |
| sidor/texter/prosa/topelius/augustas.htm           |  35,478 |                    1/0/0/0 |     1 |         35,478 | –/–/–/0.00              |
| sidor/texter/prosa/johanssonb/03julmin.htm         |  59,579 |                    1/1/0/0 |     2 |         29,790 | 0.00/0.00/–/0.00        |
| sidor/texter/prosa/eklundb/01inledning.html        | 144,245 |                    5/0/0/0 |     5 |         28,849 | 0.00/0.00/0.00/0.00     |
| sidor/texter/prosa/knapeev/erikfala/erikfa04.htm   |  27,794 |                    1/0/0/0 |     1 |         27,794 | –/–/–/1.00              |
| sidor/texter/prosa/tornudd/043kahra.htm            |  97,385 |                    4/0/0/0 |     4 |         24,346 | 0.00/0.00/0.00/0.00     |
| sidor/texter/prosa/johanssonb/04daglig.htm         |  72,511 |                    1/2/0/0 |     3 |         24,170 | 0.00/0.50/0.00/0.17     |
| sidor/texter/prosa/johanssonb/66kvinn.html         |  71,087 |                    1/2/0/0 |     3 |         23,696 | 0.00/0.00/–/0.00        |
| sidor/texter/bidrag/div/kottkrig.htm               |  22,629 |                    1/0/0/0 |     1 |         22,629 | 0.50/–/–/0.33           |
| sidor/texter/prosa/knapeev/erikfala/erikfa06.htm   |  21,584 |                    1/0/0/0 |     1 |         21,584 | 0.00/–/–/1.00           |
| sidor/texter/prosa/fa/fa1901_.html                 | 318,729 |                    5/4/3/3 |    15 |         21,249 | 0.09/0.08/0.00/0.00     |
| sidor/texter/prosa/wikmana/vals/02vals.html        |  75,142 |                    1/3/0/0 |     4 |         18,786 | –/–/0.00/0.00           |
| sidor/texter/prosa/hedstrom/innehavh.htm           |  35,936 |                    2/0/0/0 |     2 |         17,968 | 0.00/0.06/0.05/0.04     |
| sidor/texter/prosa/wikmana/vals/03vals.html        | 105,657 |                    1/5/0/0 |     6 |         17,610 | 0.00/0.00/0.00/0.00     |
| sidor/texter/prosa/schantzh/semi/282dimi.html      |  35,092 |                    1/1/0/0 |     2 |         17,546 | 0.06/0.00/0.00/0.06     |
| sidor/texter/prosa/knapeev/erikfala/erikfa02.htm   |  17,520 |                    1/0/0/0 |     1 |         17,520 | –/–/–/1.00              |
| sidor/texter/prosa/asbacka/ogats/01inledning.html  |  86,126 |                    1/4/0/0 |     5 |         17,225 | –/–/0.00/0.50           |
