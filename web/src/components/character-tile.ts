import { figureChoice } from "../character/choice.js";
import { visualLevel } from "../character/figures.js";
import { pressable } from "./click.js";
import { h } from "../dom.js";
import type { GameState } from "../types.js";

/** The pictures made so far. The screen is redrawn on every update, so a picture is drawn again only when the figure or level changes. */
const images = new Map<string, string>();

/** The small figure next to the level bar. It is a picture of one frame, not a live scene; a click opens the Character view. */
export function characterTile(state: GameState): HTMLElement {
  const { figure, level } = figureChoice(state, location.search);
  const shown = visualLevel(level);
  const key = `${figure}|${shown}|${document.documentElement.dataset.theme ?? ""}`;
  const img = h("img", { class: "char-tile-img", alt: "", width: 78, height: 78, draggable: false });
  const known = images.get(key);
  if (known) img.src = known;
  else {
    void import("../character/snapshot.js").then((module) => {
      const url = module.figureImage(figure, shown);
      if (!url) return;
      images.set(key, url);
      img.src = url;
    });
  }
  const tile = h("div", { class: "char-tile", "aria-label": "Open the Character view" }, img);
  return pressable(tile, () => {
    location.hash = "#/character";
  });
}
