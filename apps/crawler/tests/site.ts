import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/** One page of the fake site: the answer the server gives for its path right now. */
export type Page =
  | { kind: "page"; links?: string[]; text: string; modified: string }
  /** A page served as these exact bytes, to test charsets and markup. No header charset unless given. */
  | { kind: "raw"; body: Uint8Array; contentType?: string }
  | { kind: "missing" }
  | { kind: "broken" };

export type Request = { path: string; status: number; userAgent: string };

/**
 * A local stand-in for the source site. It behaves like the real one where the crawler cares:
 * it answers 304 to If-Modified-Since, and redirects a missing page to /notfound.html.
 * Change `pages` between runs to play "a later night".
 */
export async function startSite(pages: Map<string, Page>) {
  const requests: Request[] = [];
  const server = createServer((req, res) => {
    const path = req.url ?? "/";
    const page = pages.get(path);
    const reply = (
      status: number,
      headers: Record<string, string> = {},
      body: string | Uint8Array = "",
    ) => {
      // The redirect target is part of the same crawler request, so it is not recorded.
      if (path !== "/notfound.html") {
        requests.push({ path, status, userAgent: req.headers["user-agent"] ?? "" });
      }
      res.writeHead(status, headers).end(body);
    };

    if (path === "/notfound.html") return reply(200, { "content-type": "text/html" });
    if (!page || page.kind === "missing") return reply(302, { location: "/notfound.html" });
    if (page.kind === "broken") return reply(500);
    if (page.kind === "raw") {
      return reply(200, { "content-type": page.contentType ?? "text/html" }, page.body);
    }
    if (req.headers["if-modified-since"] === page.modified) return reply(304);
    const links = (page.links ?? []).map((href) => `<a href="${href}">x</a>`).join(" ");
    reply(
      200,
      { "content-type": "text/html; charset=utf-8", "last-modified": page.modified },
      `<html><body>${page.text} ${links}</body></html>`,
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    /** The requests since the last call. */
    take: () => requests.splice(0),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
