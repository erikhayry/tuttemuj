import { Locate } from "./command.ts";
import { AppDef } from "./definition.ts";
import { advance } from "./game/advance.ts";
import { gemOf } from "./game/gems.ts";
import {
  recordButton,
  recordGems,
  recordResults,
  recordSource,
  recordVisits,
} from "./game/record.ts";
import { Location } from "./model.ts";
import { settingsUpdate } from "./settings-update.ts";

// UPDATE
// One pure handler per message tag: `(model, message) -> next model + Commands`. `$.model` is the
// Model before this step, `$.evolve` changes the given fields and keeps the rest (like Foldkit's
// `modifyFields`), and `.run` issues a Command. A message added to AppMessage does not compile
// until it has a handler here.
//
// Handlers that change the progress go through `advance` (game/advance.ts): it checks the badges,
// and gives back the new progress and the Commands that save it and show a toast.

export const update = {
  ...settingsUpdate,

  ClickedLocate: AppDef.update("ClickedLocate", ($) =>
    $.evolve({ location: Location.Locating() }).run(Locate.make()),
  ),

  // A new position may stand on a named viewpoint (`advance` checks it).
  SucceededLocate: AppDef.update("SucceededLocate", ($, { position, today }) => {
    const model = { ...$.model, location: Location.Located({ position }), selected: null, today };
    const { progress, commands } = advance(model, $.queries.game, (p) => p);
    return $.evolve({ location: model.location, selected: null, today, progress }).run(...commands);
  }),

  // Walking: like a new position, but an open button stays open and its results load again for
  // the new spot (the query's args change).
  MovedPosition: AppDef.update("MovedPosition", ($, { position, today }) => {
    const model = { ...$.model, location: Location.Located({ position }), today };
    const { progress, commands } = advance(model, $.queries.game, (p) => p);
    return $.evolve({ location: model.location, today, progress }).run(...commands);
  }),

  FailedLocate: AppDef.update("FailedLocate", ($, { reason }) =>
    $.evolve({ location: Location.Failed({ reason }) }),
  ),

  // Results need a position; the buttons only show once there is one.
  ClickedButton: AppDef.update("ClickedButton", ($, { id }) => {
    if ($.model.location._tag !== "Located") return $.model;
    const { progress, commands } = advance($.model, $.queries.game, (p) => recordButton(p, id));
    return $.evolve({ selected: id, progress }).run(...commands);
  }),

  ClickedBack: AppDef.update("ClickedBack", ($) => $.evolve({ selected: null })),

  // Min samling is a screen of its own; closing it returns to where the visitor was.
  ClickedCollection: AppDef.update("ClickedCollection", ($) => $.evolve({ screen: "collection" })),
  ClickedCloseCollection: AppDef.update("ClickedCloseCollection", ($) =>
    $.evolve({ screen: "main" }),
  ),
  SelectedCollectionTab: AppDef.update("SelectedCollectionTab", ($, { tab }) =>
    $.evolve({ collectionTab: tab }),
  ),

  // The catalogue arrived: what was collected before it may already earn badges.
  LoadedGame: AppDef.update("LoadedGame", ($) => {
    const { progress, commands } = advance($.model, $.queries.game, (p) => p);
    return $.evolve({ progress }).run(...commands);
  }),

  LoadedVisited: AppDef.update("LoadedVisited", ($, { placeIds }) => {
    const { progress, commands } = advance($.model, $.queries.game, (p) =>
      recordVisits(p, placeIds, $.model.today),
    );
    return $.evolve({ progress }).run(...commands);
  }),

  // Answers shown: record them, and any gem they hold within 60 m is found.
  LoadedResults: AppDef.update("LoadedResults", ($, { response }) => {
    const { location, today } = $.model;
    const { progress, commands } = advance($.model, $.queries.game, (p, game) => {
      const found =
        game && location._tag === "Located"
          ? response.results.flatMap((r) => gemOf(game.gems, r, location.position)?.id ?? [])
          : [];
      return recordGems(recordResults(p, response, today), found, today);
    });
    return $.evolve({ progress }).run(...commands);
  }),

  // The link itself opens the page; this only records that it was opened.
  ClickedSource: AppDef.update("ClickedSource", ($, { url }) => {
    const { progress, commands } = advance($.model, $.queries.game, (p) => recordSource(p, url));
    return $.evolve({ progress }).run(...commands);
  }),
};
