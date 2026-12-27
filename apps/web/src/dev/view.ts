import { Mount } from "effect/ui";
import { AttachMap } from "./map.ts";
import { DevDef, DevMessage, type DevModel, type OverlayName } from "./model.ts";

// The dev panel: a "Dev" button in the bottom-left corner (the Effect UI DevTools button sits
// bottom-right) and, when open, the map, the position and the overlay toggles. Developer-only, so
// its text is plain English, not from the message catalogs.

const LABELS: Record<OverlayName, string> = {
  places: "Places",
  gems: "Gems",
  cameras: "Camera points",
  radii: "50 m / 200 m",
};

export const view = DevDef.view((h, model: DevModel) =>
  h.div.class("dev").children(
    h.button
      .class("dev-toggle")
      .attrs({ type: "button", "aria-expanded": model.open ? "true" : "false" })
      .on("click", DevMessage.ClickedToggle())
      .children("Dev"),
    model.open &&
      h.section
        .class("dev-panel")
        .attrs({ "aria-label": "Dev map" })
        .children(
          // An element takes one mount. `Mount.map` turns what the mount reports (a position)
          // into this component's message.
          h.div
            .class("dev-map")
            .attrs({ "data-testid": "dev-map" })
            .onMount(
              AttachMap({ position: model.position, overlays: model.overlays }).pipe(
                Mount.map((position) => DevMessage.MovedOnMap({ position })),
              ),
            ),
          h.div.class("dev-row").children(
            h.output
              .class("dev-position")
              .attrs({ "data-testid": "dev-position" })
              .children(`${model.position.lat.toFixed(6)}, ${model.position.lng.toFixed(6)}`),
            h.button
              .class("dev-button")
              .attrs({ type: "button" })
              .on("click", DevMessage.ClickedCopy())
              .children(model.copied ? "Copied" : "Copy"),
          ),
          h.div.class("dev-row").children(
            (Object.keys(LABELS) as Array<OverlayName>).map((overlay) =>
              h.label.class("dev-check").children(
                h.input
                  .attrs({ type: "checkbox" })
                  .checked(model.overlays[overlay])
                  .on("change", ({ checked }) => DevMessage.ToggledOverlay({ overlay, checked })),
                LABELS[overlay],
              ),
            ),
          ),
          h.p
            .class("dev-help")
            .children("Click: teleport · drag the dot · arrows/WASD: 5 m (Shift: 25 m)"),
        ),
  ),
);
