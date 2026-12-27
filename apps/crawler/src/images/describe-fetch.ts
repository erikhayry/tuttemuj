/**
 * One polite image fetch for `images:describe-next` (#343): the crawler's User-Agent and timeout,
 * into the run's temporary folder, converted to a JPEG for Claude to look at. The caller waits
 * CRAWL_DELAY_MS between calls. The source file is deleted at once; the JPEG stays until
 * `images:describe-save`.
 */
import { createHash } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Config } from "../config.ts";
import type { DescribeCandidate } from "./describe-candidates.ts";
import type { Fingerprint } from "./describe-copies.ts";
import { dHash } from "./dhash.ts";
import { prepareImage } from "./prepare.ts";

const IMAGE_FILE = /\.(jpe?g|png|gif)$/i;

/** The JPEG and its fingerprint, or undefined (logged) when the fetch or conversion failed. */
export async function fetchForDescribe(
  config: Config,
  c: DescribeCandidate,
  dir: string,
  n: number,
): Promise<{ jpgPath: string; fingerprint: Fingerprint } | undefined> {
  // The larger version the thumbnail links to, when there is one: landmarks are easier to see.
  const fetchUrl =
    c.image.fullUrl && IMAGE_FILE.test(c.image.fullUrl) ? c.image.fullUrl : c.image.url;
  const src = join(dir, `src-${n}`);
  const jpgPath = join(dir, `image-${n + 1}.jpg`);
  try {
    const res = await fetch(fetchUrl, {
      headers: { "User-Agent": config.USER_AGENT },
      signal: AbortSignal.timeout(config.CRAWL_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    const fingerprint = {
      bytes: bytes.length,
      sha1: createHash("sha1").update(bytes).digest("hex"),
    };
    await writeFile(src, bytes);
    await prepareImage(src, jpgPath);
    return { jpgPath, fingerprint: { ...fingerprint, dhash: await dHash(jpgPath) } };
  } catch (err) {
    console.error(`skip ${c.image.url}: ${err instanceof Error ? err.message : err}`);
    return undefined;
  } finally {
    await rm(src, { force: true });
  }
}
