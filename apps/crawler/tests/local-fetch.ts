import { SOURCE_ORIGIN } from "@tuttemuj/schema";

// Preloaded into the crawl process (`node --import`). Source URLs must be on nykarlebyvyer.nu,
// so the crawler is not given localhost URLs: instead its requests are sent to the local site here.
// Any other address fails, so the test can never reach the network.
const local = process.env.TEST_SITE_ORIGIN;
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (!local || !url.startsWith(`${SOURCE_ORIGIN}/`)) {
    throw new Error(`Test tried to fetch outside the local site: ${url}`);
  }
  return realFetch(local + url.slice(SOURCE_ORIGIN.length), init);
};
