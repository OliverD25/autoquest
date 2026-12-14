import { h } from "./dom.js";

export function worldSlot(): HTMLElement {
  return h("section", { class: "panel world-panel" }, h("h2", {}, "World"));
}
