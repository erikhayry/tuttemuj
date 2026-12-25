import type { CoordsNextResponse } from "@tuttemuj/schema";
import { AsyncResult } from "effect/reactivity";
import { Component } from "effect/ui";
import { HtmlCommand } from "effect/ui/html";
import type { ApiFailed } from "./api/services/Api.ts";
import { Ignore, Save } from "./command.ts";
import { AppDef } from "./definition.ts";
import type { AppModel } from "./model.ts";
import { CoordsInput } from "./view/form.ts";

// UPDATE
// One pure handler per message tag: `(model, message) -> next model + Commands`. `$.model` is the
// Model before this step, `$.evolve` changes the given fields and keeps the rest (like Foldkit's
// `modifyFields`), and `.run` issues a Command. `$.queries` holds the query results.

/** The name of the place on screen, if one is (and it is not being replaced). */
const currentName = (
  next: AsyncResult.AsyncResult<CoordsNextResponse, ApiFailed>,
): string | undefined =>
  AsyncResult.isSuccess(next) && !next.waiting ? next.value.place?.name : undefined;

/** The fields that clear the form and fetch the next place that is not in `skipped`. */
const advance = (model: AppModel, skipped: ReadonlyArray<string>): Partial<AppModel> => ({
  input: "",
  saving: false,
  saveError: null,
  skipped,
  round: model.round + 1,
});

export const update = {
  LoadedNext: AppDef.update("LoadedNext", ($, { response }) => {
    const point = response.place?.proposal?.location;
    // Focus the field once this render is on screen. `Component.noop` means "send no message back".
    return $.evolve({ input: point ? `${point.lat}, ${point.lng}` : "" }).run(
      HtmlCommand.focus(CoordsInput, () => Component.noop),
    );
  }),

  ChangedInput: AppDef.update("ChangedInput", ($, { text }) =>
    $.evolve({ input: text, saveError: null }),
  ),

  SubmittedCoords: AppDef.update("SubmittedCoords", ($) => {
    const name = currentName($.queries.next);
    if (!name || $.model.saving || !$.model.input.trim()) return $.model;
    return $.evolve({ saving: true, saveError: null }).run(
      Save.make({ name, input: $.model.input }),
    );
  }),

  SucceededSave: AppDef.update("SucceededSave", ($, { name, location }) =>
    $.evolve({
      ...advance($.model, $.model.skipped),
      saved: [{ name, location }, ...$.model.saved],
    }),
  ),

  ClickedNotInNykarleby: AppDef.update("ClickedNotInNykarleby", ($) => {
    const name = currentName($.queries.next);
    if (!name || $.model.saving) return $.model;
    return $.evolve({ saving: true, saveError: null }).run(Ignore.make({ name }));
  }),

  SucceededIgnore: AppDef.update("SucceededIgnore", ($, { name }) =>
    $.evolve({ ...advance($.model, $.model.skipped), ignored: [name, ...$.model.ignored] }),
  ),

  RejectedSave: AppDef.update("RejectedSave", ($, { reason }) =>
    $.evolve({ saving: false, saveError: reason }),
  ),

  FailedSave: AppDef.update("FailedSave", ($) => $.evolve({ saving: false, saveError: "api" })),

  ClickedSkip: AppDef.update("ClickedSkip", ($) => {
    const name = currentName($.queries.next);
    // While a save is on its way, skipping would show the next place and then jump past it.
    if (!name || $.model.saving) return $.model;
    return $.evolve(advance($.model, [...$.model.skipped, name]));
  }),

  ClickedRetry: AppDef.update("ClickedRetry", ($) => $.evolve(advance($.model, $.model.skipped))),
};
