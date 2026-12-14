import { h } from "../dom.js";

/** The pictures made so far, one per line and tier. The screen is redrawn on every update, so a picture is drawn once. */
const images = new Map<string, string>();

/** A small picture of one item, drawn as one frame like the Main tile does; a filled square if the browser cannot draw it. */
export function itemPicture(lineId: string, tier: number): HTMLElement {
  const key = `${lineId}|${tier}`;
  const img = h("img", { class: "item-img", alt: "", width: 38, height: 38, draggable: false });
  const known = images.get(key);
  if (known) img.src = known;
  else {
    void import("../character/snapshot.js").then((module) => {
      const url = module.itemImage(lineId, tier, 76);
      if (!url) return;
      images.set(key, url);
      img.src = url;
    });
  }
  return h("div", { class: "item-box filled" }, img);
}
