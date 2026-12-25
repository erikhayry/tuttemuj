import type { CoordsImage } from "@tuttemuj/schema";
import type { H } from "./shared.ts";

const LABELS: Record<CoordsImage["match"], string> = {
  image: "Shows this place",
  page: "Page about this place",
  mention: "Page mentions it",
};

// Images are loaded straight from nykarlebyvyer.nu and each links to its page; never rehosted.
export const imagesView = (h: H, images: ReadonlyArray<CoordsImage>) =>
  images.length === 0
    ? h.p.class("muted").children("No images for this place.")
    : h.ul.class("images").children(
        images.map((image) =>
          // `key` ties each element to its URL, like React's `key`, so a new place never shows an
          // old picture while the new one loads.
          h.li
            .key(image.url)
            .class(image.panorama && "panorama")
            .children(
              h.a
                .class("figure")
                .attrs({ href: image.pageUrl, target: "_blank", rel: "noopener" })
                .children(
                  h.img.attrs({
                    src: image.url,
                    alt: image.alt ?? image.pageTitle,
                    loading: "lazy",
                  }),
                  h.span.class("figure-label").children(LABELS[image.match]),
                  h.span(image.pageTitle),
                ),
            ),
        ),
      );
