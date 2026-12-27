import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Spot } from "../api/services/Api.ts";

// The dev map's own state. It is a second, separate component (mounted by dev/main.ts beside the
// app), so nothing here is in the app's Model.

export const OverlayName = Schema.Literals(["places", "gems", "cameras", "radii"]);
export type OverlayName = typeof OverlayName.Type;

/** Which layers the map draws. */
export const Overlays = Schema.Struct({
  places: Schema.Boolean,
  gems: Schema.Boolean,
  cameras: Schema.Boolean,
  /** The 50 m visit and 200 m gem-hint circles around the position. */
  radii: Schema.Boolean,
});
export type Overlays = typeof Overlays.Type;

export const DevModel = Schema.Struct({
  open: Schema.Boolean,
  position: Spot,
  overlays: Overlays,
  copied: Schema.Boolean,
});
export type DevModel = typeof DevModel.Type;

export const DevProps = Schema.Struct({ initialPosition: Spot });

export const DevMessage = UiSchema.TaggedEnum({
  ClickedToggle: {},
  /** A click on the map or the end of a marker drag. */
  MovedOnMap: { position: Spot },
  /** An arrow or WASD key: metres north and east. */
  PressedWalk: { north: Schema.Number, east: Schema.Number },
  ToggledOverlay: { overlay: OverlayName, checked: Schema.Boolean },
  ClickedCopy: {},
  Copied: {},
});
export type DevMessage = typeof DevMessage.Type;

export const init = ($: { readonly props: typeof DevProps.Type }): DevModel => ({
  open: false,
  position: $.props.initialPosition,
  overlays: { places: true, gems: true, cameras: false, radii: true },
  copied: false,
});

// The definition without `init`, `update` or `view`, so update.ts and view.ts can be typed
// against it (as the app's definition.ts).
export const DevDef = Html.component({
  name: "DevMap",
  props: DevProps,
  model: DevModel,
  message: DevMessage,
});
