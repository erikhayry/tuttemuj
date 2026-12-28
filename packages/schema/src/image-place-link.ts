// How an image is tied to a place in the database (`image_places`, #392). The loader writes one row
// per image and place; the v1 button "Visa gamla bilder härifrån" reads it.
import { Schema } from "effect";

/**
 * Where the link comes from: a page's image fact (`page_fact`), our own description of the picture
 * (`scene`, data/derived/image-scenes.jsonl), or both agree (`both`).
 */
export const ImagePlaceSource = Schema.Literals(["page_fact", "scene", "both"]);
export type ImagePlaceSource = typeof ImagePlaceSource.Type;

/**
 * For a scene link, how the describer knew: the page ties the image to the place (`page`), it is
 * recognised in the picture (`landmark`, incl. printed text), or a `sameAs` copy of the picture
 * names it (`same_as`, #390). Null for a page fact alone.
 */
export const ImagePlaceVia = Schema.Literals(["page", "landmark", "same_as"]);
export type ImagePlaceVia = typeof ImagePlaceVia.Type;
