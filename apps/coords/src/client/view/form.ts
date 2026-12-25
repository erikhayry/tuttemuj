import { Html } from "effect/ui/html";
import { AppMessage } from "../message.ts";
import type { AppModel, SaveError } from "../model.ts";
import { appButton, type H } from "./shared.ts";

const ERRORS: Record<SaveError, string> = {
  unreadable: "No coordinates found. Paste “63.5241, 22.5285” or a full Google Maps URL.",
  "outside-area": "Not saved: that point is outside the Nykarleby area.",
  "already-located": "This place already has coordinates. Press Skip.",
  api: "Not saved: the local server did not answer.",
};

// A ref names one element so a Command can reach it after a render, like React's `useRef`.
// `update` focuses the field each time a new place arrives (see LoadedNext).
export const CoordsInput = Html.ref("Coords.input", "input");

export const coordsForm = (h: H, model: AppModel) =>
  // A `submit` handler also fires on Enter, and the runtime stops the browser reloading the page.
  h.form
    .class("coords-form")
    .on("submit", AppMessage.SubmittedCoords())
    .children(
      h.input
        .ref(CoordsInput)
        .class("input")
        .attrs({
          type: "text",
          "aria-label": "Coordinates",
          placeholder: "Paste coordinates or a Google Maps URL",
          autocomplete: "off",
        })
        // A controlled input, as in React: the Model holds the text.
        .value(model.input)
        .on("input", ({ value }) => AppMessage.ChangedInput({ text: value })),
      h.button.class("button").attrs({ type: "submit" }).disabled(model.saving).children("Save"),
      appButton(h, "Skip", AppMessage.ClickedSkip(), { quiet: true, disabled: model.saving }),
      appButton(h, "Not in Nykarleby", AppMessage.ClickedNotInNykarleby(), {
        quiet: true,
        disabled: model.saving,
      }),
      model.saveError &&
        h.p.class("error").attrs({ role: "alert" }).children(ERRORS[model.saveError]),
    );
