import { h } from "../dom.js";
import { toolLookLevel } from "../tools/module.js";

/** The pictures made so far, one per colour and look level. The screen is redrawn on every update, so a picture is drawn once. */
const images = new Map<string, string>();

/** A small picture of a tool's module; a filled square if the browser cannot draw it. */
export function toolPicture(colour: string, level: number): HTMLElement {
  const key = `${colour}|${toolLookLevel(level)}|${document.documentElement.dataset.theme ?? ""}`;
  const img = h("img", { class: "item-img", alt: "", width: 38, height: 38, draggable: false });
  const known = images.get(key);
  if (known) img.src = known;
  else {
    void import("../character/snapshot.js").then((module) => {
      const url = module.toolImage(colour, level, 76);
      if (!url) return;
      images.set(key, url);
      img.src = url;
    });
  }
  return h("div", { class: "item-box filled tool-box" }, img);
}
