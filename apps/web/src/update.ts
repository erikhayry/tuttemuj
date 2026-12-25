import { Locate } from "./command.ts";
import { AppDef } from "./definition.ts";
import { Location } from "./model.ts";

// UPDATE
// One pure handler per message tag: `(model, message) -> next model + Commands`. `$.model` is the
// Model before this step, `$.evolve` changes the given fields and keeps the rest (like Foldkit's
// `modifyFields`), and `.run` issues a Command. A message added to AppMessage does not compile
// until it has a handler here.

export const update = {
  ClickedLocate: AppDef.update("ClickedLocate", ($) =>
    $.evolve({ location: Location.Locating() }).run(Locate.make()),
  ),

  SucceededLocate: AppDef.update("SucceededLocate", ($, { position }) =>
    $.evolve({ location: Location.Located({ position }), selected: null }),
  ),

  FailedLocate: AppDef.update("FailedLocate", ($, { reason }) =>
    $.evolve({ location: Location.Failed({ reason }) }),
  ),

  // Results need a position; the buttons only show once there is one.
  ClickedButton: AppDef.update("ClickedButton", ($, { id }) =>
    $.model.location._tag === "Located" ? $.evolve({ selected: id }) : $.model,
  ),

  ClickedBack: AppDef.update("ClickedBack", ($) => $.evolve({ selected: null })),
};
