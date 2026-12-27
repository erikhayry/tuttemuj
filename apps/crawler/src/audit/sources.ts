// Check 1: every fact links to a page we crawled (`status: "fetched"` in data/frontier.jsonl).
import { type AuditFinding, SOURCE_ORIGIN } from "@tuttemuj/schema";
import type { AuditData } from "./load.ts";

/** Keys whose values are page links. Image links (`url` in images, `imageUrl`) are not pages. */
const PAGE_KEYS = new Set(["sourceUrl", "sourceUrls", "pages", "mainPage", "pageUrl", "primary"]);

/** Every page link in a JSON value, with the key it sat under. `url` counts only inside `duplicates`. */
function* pageLinks(value: unknown, key = "", parent = ""): Generator<string | null> {
  if (Array.isArray(value)) {
    if (PAGE_KEYS.has(key) && value.length === 0) yield null;
    for (const v of value) yield* pageLinks(v, key, parent);
  } else if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) yield* pageLinks(v, k, key || parent);
  } else if (typeof value === "string" && value.startsWith(SOURCE_ORIGIN)) {
    if (PAGE_KEYS.has(key) || (key === "url" && parent === "duplicates")) yield value;
  }
}

export function checkSources(data: AuditData): AuditFinding[] {
  const fetched = new Set(data.frontier.filter((f) => f.status === "fetched").map((f) => f.url));
  const status = new Map(data.frontier.map((f) => [f.url, f.status]));
  const findings: AuditFinding[] = [];
  const notCrawled = (url: string, where: string, severity: AuditFinding["severity"]) => {
    if (fetched.has(url)) return;
    findings.push({
      check: "sources",
      severity,
      kind: "not-crawled",
      detail: `${url} is ${status.get(url) ?? "not in the frontier"}`,
      where,
    });
  };
  for (const { file, page } of data.pages) notCrawled(page.sourceUrl, file, "error");
  for (const { file, json } of data.linked) {
    const seen = new Set<string>();
    for (const url of pageLinks(json)) {
      if (url === null) {
        findings.push({
          check: "sources",
          severity: "error",
          kind: "no-source",
          detail: "a fact with an empty list of source pages",
          where: file,
        });
      } else if (!seen.has(url)) {
        seen.add(url);
        notCrawled(url, file, "error");
      }
    }
  }
  // image-scenes.jsonl is appended to by a batch agent and not edited here, so only listed.
  const seen = new Set<string>();
  for (const s of data.scenes) {
    if (seen.has(s.pageUrl)) continue;
    seen.add(s.pageUrl);
    notCrawled(s.pageUrl, "derived/image-scenes.jsonl", "warning");
  }
  return findings;
}
