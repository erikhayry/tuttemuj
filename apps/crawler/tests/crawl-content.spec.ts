import { expect, test } from "@playwright/test";
import { ENTRY, setup, url } from "./run-crawl.ts";
import type { Page } from "./site.ts";

const DIR = "/sidor/texter/hus";
const latin = `${DIR}/latin.htm`;
const utf8 = `${DIR}/utf8.htm`;
const undeclared = `${DIR}/undeclared.htm`;
const IMG = url("/bilder/kartor");

/** One byte per character, as an old ISO-8859-1 / windows-1252 page is stored. */
const latin1 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

// The old pages on the site: an ISO-8859-1 meta charset, relative links, sized <img> tags in caps.
const LATIN_PAGE = `<html><head>
<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><title>Gården</title>
</head><body>Gården vid ån
<a href="../pers/b.htm">relative</a>
<a href="http://nykarlebyvyer.nu/sidor/x.html#top">old host</a>
<a href="/sidor/kortindi/XXAX009S.HTM">upper case</a>
<a href="mailto:a@b.c">mail</a> <a href="javascript:void(0)">js</a>
<a href="https://example.com/a.htm">other site</a> <a href="/bilder/foto.jpg">image file</a>
<a href="/notfound.html">not found</a> <a href="/sidor/nyheter/old2501.html">news archive</a>
<img src="../../../gif/P2.GIF" width="18" height="9">
<IMG SRC="../../../bilder/kartor/1800-skala.jpg" WIDTH="309" HEIGHT="28">
<img src="../../../bilder/kartor/1800-4.JPG" width="571" height="724" alt=" Karta  1800 ">
<img src="../../../bilder/kartor/1800-4.JPG" width="571" height="724">
<a href="../../../bilder/kartor/big.jpg"><img src="../../../bilder/kartor/t.jpg" width="120" height="90"></a>
<img src="../../../bilder/a.jpg">
<img src="../../../bilder/b.jpg" width="100%" height="400">
<img src="https://example.com/c.jpg" width="800" height="600">
</body></html>`;

test("the crawl decodes old charsets and keeps only site links and large images", async () => {
  const pages = new Map<string, Page>([
    [ENTRY, { kind: "broken" }],
    [latin, { kind: "raw", body: latin1(LATIN_PAGE) }],
    [
      utf8,
      {
        kind: "raw",
        body: new TextEncoder().encode("<p>Kyrkogård</p>"),
        contentType: "text/html; charset=utf-8",
      },
    ],
    // No charset anywhere and not valid UTF-8: read as windows-1252.
    [undeclared, { kind: "raw", body: latin1("<p>Österbotten</p>") }],
  ]);
  // Only the three pages above: links they add stay pending for a later night.
  const { night, cached, close } = await setup(pages, [latin, utf8, undeclared]);

  try {
    const run = await night({ CRAWL_LIMIT: "3" });
    expect(run.run).toMatchObject({ fetched: 3 });

    await test.step("the cached copy is decoded text", async () => {
      expect(await cached(latin)).toContain("Gården vid ån");
      expect(await cached(utf8)).toContain("Kyrkogård");
      expect(await cached(undeclared)).toContain("Österbotten");
    });

    await test.step("links are made absolute and canonical; others are dropped", async () => {
      // Resolved against the page, moved to https://www, without the #fragment, case kept.
      for (const path of [
        "/sidor/texter/pers/b.htm",
        "/sidor/x.html",
        "/sidor/kortindi/XXAX009S.HTM",
      ]) {
        expect(run.entry(path), path).toBeDefined();
      }
      const dropped = ["/bilder/foto.jpg", "/notfound.html", "/sidor/nyheter/old2501.html"];
      for (const path of dropped) expect(run.entry(path), path).toBeUndefined();
      expect(run.urls().every((u) => u.startsWith(url("/sidor/")))).toBe(true);
    });

    await test.step("large images are stored with absolute URLs and alt text", async () => {
      // Icons, thin strips, images without a pixel size and other hosts are skipped; a small
      // thumbnail is kept when it links to its larger version. The repeated image is stored once.
      expect(run.entry(latin)?.images).toEqual([
        { url: `${IMG}/1800-4.JPG`, width: 571, height: 724, alt: "Karta 1800" },
        { url: `${IMG}/t.jpg`, width: 120, height: 90, fullUrl: `${IMG}/big.jpg` },
      ]);
      expect(run.entry(utf8)?.images).toEqual([]);
    });
  } finally {
    await close();
  }
});
