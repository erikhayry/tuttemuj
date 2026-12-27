# Event years and `date-reviews.json`

`pnpm --filter @tuttemuj/crawler data:audit` flags an event year the page does not state (`year-not-on-page`, needs `.cache/pages`). The rule (#300):

- **Stated**: the page writes the year in some form. Digits, also split by a tag ("19<span>68"); a decade ("sextiotalet", "60-talet", "1830-talet" for a circa year); two digits ("-34", "22/11-03", "1977–78"). The audit understands these forms.
- **Derivable**: the year follows from the page alone. Examples: "följande år" after a stated year, an age after a stated birth year, "i fjol" in an article whose date the page gives. Add it to `data/sources/date-reviews.json` (`DateReview`: `sourceUrl`, `event`, `year`, `note` in our own words). The audit then stops flagging it.
- **Outside knowledge**: the year needs something the page does not say, for example "första världskriget" → 1914, "vinterkriget" → 1939, or "efter branden" with no year for the fire. Remove the year: delete the event's `date` and keep the event.

Event years may go back to year 1, since the site states graves from about 100 AD. Birth, death, building and image years before 1300 are still flagged as typos.
