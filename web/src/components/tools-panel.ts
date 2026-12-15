import { toolPicture } from "./tool-picture.js";
import { clear, h } from "../dom.js";
import { listedTools, NO_TOOLS_TEXT, type ToolView } from "../tools/model.js";

/** Nothing here is a button or a link: the panel only shows what the chat registered. */
export function fillTools(box: HTMLElement, views: readonly ToolView[], pictureLevel: (view: ToolView) => number): void {
  clear(box);
  if (views.length === 0) return void box.appendChild(h("div", { class: "muted" }, NO_TOOLS_TEXT));
  const { shown, more } = listedTools(views);
  for (const view of shown) {
    const uses = view.uses.length > 0 ? view.uses.map((u) => h("span", { class: `tool-chip use-${u.kind}` }, u.text)) : [h("span", { class: "muted" }, "nobody yet")];
    box.appendChild(
      h(
        "div",
        { class: "tool-row", "data-tool": view.id },
        toolPicture(view.colour, pictureLevel(view)),
        h("div", { class: "tool-main" }, h("div", { class: "item-name" }, view.name), h("div", { class: "muted" }, `LVL ${view.level}${view.nextLook ? " · next look: ???" : ""}`)),
        h("div", { class: "tool-home muted" }, `born in ${view.homeName}`),
        h("div", { class: "tool-uses" }, h("span", { class: "muted" }, "used by"), uses),
      ),
    );
  }
  if (more > 0) box.appendChild(h("div", { class: "muted" }, `+${more} more`));
}
