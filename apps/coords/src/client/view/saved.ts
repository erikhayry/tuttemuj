import type { AppModel } from "../model.ts";
import type { H } from "./shared.ts";

export const savedView = (h: H, model: AppModel) => {
  const lines = [
    ...model.saved.map((s) => `${s.name} (${s.location.lat}, ${s.location.lng})`),
    ...model.ignored.map((name) => `${name} (not in Nykarleby)`),
  ];
  return (
    lines.length > 0 &&
    h.section
      .class("card")
      .children(
        h.h2
          .class("section-title")
          .children(`Saved: ${model.saved.length} · Not in Nykarleby: ${model.ignored.length}`),
        h.ul(lines.map((line) => h.li(line))),
        h.p.class("muted").children("Tell Claude “stop” to build, commit and push."),
      )
  );
};
