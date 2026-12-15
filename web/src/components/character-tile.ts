import { figureChoice } from "../character/choice.js";
import { visualLevel } from "../character/figures.js";
import { hasNewItem, readItems } from "../character/items-state.js";
import { hasNewUpgrade, readRevealed, shownLevel } from "../character/reveal.js";
import { toolLinesOf } from "../tools/lines.js";
import { pressable } from "./click.js";
import { h } from "../dom.js";
import type { GameState } from "../types.js";

/** The pictures made so far. The screen is redrawn on every update, so a picture is drawn again only when the figure or level changes. */
const images = new Map<string, string>();

/**
 * The small figure next to the level bar. It is a picture of one frame, not a live scene; a click opens the Character view.
 * It draws only the figure at what this browser has revealed; a level or an item above that shows a mark, never the upgrade itself.
 */
export function characterTile(state: GameState): HTMLElement {
  const { figure, level, truth, mode } = figureChoice(state, location.search);
  const revealed = mode === "live" ? readRevealed() : 0;
  const shown = mode === "live" ? Math.max(1, shownLevel(truth, revealed)) : visualLevel(level);
  const lines = (state.character?.lines ?? []).map(({ id, name, level }) => ({ id, name, level }));
  const fresh = mode === "live" && (hasNewUpgrade(truth, revealed) || hasNewItem([...lines, ...toolLinesOf(state)], readItems()));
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
  const tile = h("div", { class: "char-tile", "aria-label": fresh ? "Open the Character view, new upgrade" : "Open the Character view" }, img, fresh ? h("span", { class: "char-tile-new" }, "new upgrade") : null);
  return pressable(tile, () => {
    location.hash = "#/character";
  });
}
