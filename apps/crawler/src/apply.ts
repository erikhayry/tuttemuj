import type { FrontierEntry } from "@tuttemuj/schema";
import type { PageCache } from "./cache.ts";
import type { FetchResult } from "./fetcher.ts";
import type { Frontier } from "./frontier.ts";
import { parsePage, sha256 } from "./parse.ts";

export type Applied = { links: number; added: number; images: number; changed: boolean };

/**
 * Store a page that came back with 200: write the cache, add new links to the frontier and
 * mark the entry `fetched` with its new hash, images and Last-Modified.
 * Shared by the normal crawl, the entry page and the refresh crawl.
 */
export async function applyFetched(
  frontier: Frontier,
  cache: PageCache,
  entry: FrontierEntry,
  result: Extract<FetchResult, { kind: "ok" }>,
  now: () => Date,
): Promise<Applied> {
  const page = parsePage(result.html, entry.url);
  await cache.write(entry.url, result.html);
  let added = 0;
  for (const link of page.links) if (frontier.add(link, entry.url, now())) added++;

  const contentHash = sha256(page.text);
  // Drop the keys that only describe an earlier failure or miss.
  const { error: _error, missingSince: _missing, ...rest } = entry;
  frontier.update({
    ...rest,
    status: "fetched",
    httpStatus: result.status,
    lastCheckedAt: now().toISOString(),
    contentHash,
    images: page.images,
    ...(result.lastModified ? { lastModified: result.lastModified } : {}),
  });
  return {
    links: page.links.length,
    added,
    images: page.images.length,
    changed: contentHash !== entry.contentHash,
  };
}
