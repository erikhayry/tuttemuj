import type { Pickup } from "./cards.ts";

const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel);

/**
 * Fill the place panel from a card: name, our own line and the years, the card's photo
 * (loaded from nykarlebyvyer.nu and linked to its page, never rehosted) and the link to
 * the place's page. No page text is shown. `undefined` hides the panel.
 */
export const showCard = (pickup: Pickup | undefined, isNew = false) => {
  const panel = q<HTMLElement>(".panel");
  const name = q<HTMLElement>(".panel__name");
  const line = q<HTMLElement>(".panel__line");
  const photo = q<HTMLAnchorElement>(".panel__photo");
  const img = q<HTMLImageElement>(".panel__img");
  const link = q<HTMLAnchorElement>(".panel__link");
  if (!panel || !name || !line || !photo || !img || !link) return;
  panel.hidden = !pickup;
  if (!pickup) return;
  const { card, marker } = pickup;
  name.textContent = `${isNew ? "Ny plats: " : ""}${card.name}`;
  line.hidden = false;
  line.textContent = card.line;
  link.href = marker.sourceUrl;
  photo.hidden = !card.image;
  if (card.image) {
    photo.href = card.image.pageUrl;
    img.src = card.image.imageUrl;
    img.alt = `Foto från ${card.name} på nykarlebyvyer.nu`;
  }
};
