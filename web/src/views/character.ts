import type { FigureId } from "../../../src/core/character.js";
import { figureChoice } from "../character/choice.js";
import { visualLevel } from "../character/figures.js";
import { revealPlaying, setRevealListener, skipReveal, syncReveal } from "../character/reveal-play.js";
import { mountCharacter } from "../character/slot.js";
import { isBigLevel, nextUpgradeText, revealLine, slotLabel, upgradeSlots, type UpgradeSlot } from "../character/upgrades.js";
import { bar } from "../components/project-card.js";
import { panel } from "../components/panels.js";
import { DEV } from "../dev.js";
import { clear, h } from "../dom.js";
import type { GameState } from "../types.js";

function figureName(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

function slotNode(slot: UpgradeSlot, flip: boolean): HTMLElement {
  const revealed = slot.state === "revealed";
  return h(
    "div",
    { class: `upgrade-slot ${slot.state}${slot.big ? " big" : ""}${flip ? " flip" : ""}`, "data-level": slot.level },
    h("div", { class: "slot-level" }, slotLabel(slot)),
    h("div", { class: revealed ? "slot-name" : "slot-secret" }, revealed ? slot.name : "???"),
  );
}

/** The parts of the view that change while the levels play. */
type Live = { row: HTMLElement; next: HTMLElement; line: HTMLElement; skip: HTMLElement; flash: HTMLElement };

/** Restarts a CSS animation on a node that stays on the page from one step to the next. */
function replay(node: HTMLElement): void {
  node.classList.remove("play");
  void node.offsetWidth;
  node.classList.add("play");
}

function fill(live: Live, figure: FigureId, shown: number, playing: boolean, stepped: boolean): void {
  clear(live.row);
  for (const slot of upgradeSlots(figure, shown)) live.row.appendChild(slotNode(slot, stepped && slot.level === shown));
  live.next.textContent = nextUpgradeText(shown);
  live.skip.hidden = !playing;
  if (stepped) {
    const big = isBigLevel(shown);
    live.line.textContent = revealLine(figure, shown);
    live.line.hidden = false;
    live.line.classList.toggle("big", big);
    live.line.classList.remove("done");
    replay(live.line);
    if (big) replay(live.flash);
  } else if (!playing) {
    live.line.classList.add("done");
  }
}

export function characterView(state: GameState): HTMLElement {
  const { player } = state;
  const choice = figureChoice(state, location.search, DEV);
  const live = choice.mode === "live";
  const shown = live ? syncReveal(choice.figure, choice.truth) : visualLevel(choice.level);
  const stage = h("div", { class: "char-stage", role: "img", "aria-label": `${figureName(choice.figure)} figure, drag to turn` });
  mountCharacter(stage, choice.figure, Math.max(1, shown));
  const lines = state.character?.lines ?? [];

  const parts: Live = {
    row: h("div", { class: "upgrade-row" }),
    next: h("div", { class: "muted" }),
    line: h("div", { class: "char-reveal", "aria-live": "polite", hidden: true }),
    skip: h("button", { class: "char-skip", type: "button", hidden: true, onclick: () => skipReveal() }, "Skip"),
    flash: h("div", { class: "char-flash", "aria-hidden": "true" }),
  };
  fill(parts, choice.figure, shown, live && revealPlaying(), false);
  setRevealListener(live ? (level, more, stepped) => fill(parts, choice.figure, level, more, stepped) : null);

  return h(
    "div",
    { class: "stack" },
    h(
      "div",
      { class: "char-grid" },
      h(
        "section",
        { class: "char-figure", "aria-label": "Your character" },
        stage,
        parts.flash,
        h("div", { class: "char-caption" }, h("div", { class: "section-title" }, "Your character"), h("div", { class: "char-name" }, figureName(choice.figure).toUpperCase())),
        h("div", { class: "char-drag" }, "drag to turn"),
        parts.line,
        parts.skip,
      ),
      h(
        "div",
        { class: "char-panels" },
        panel(
          "Level",
          "",
          h("div", { class: "char-level" }, h("span", { class: "char-lvl" }, `LVL ${player.level}`), bar(player.xpIntoLevel, player.xpForNext, "big"), h("span", { class: "muted" }, `${player.xpIntoLevel} / ${player.xpForNext} XP`)),
        ),
        panel("Upgrades by level", "", parts.row, parts.next),
        panel(
          "Items from how you work",
          "char-items",
          h(
            "div",
            { class: "item-grid" },
            lines.length === 0
              ? h("div", { class: "muted" }, "No lines yet")
              : lines.map((line) =>
                  h("div", { class: "item-line" }, h("div", { class: "item-box" }, "???"), h("div", {}, h("div", { class: "item-name" }, line.name), h("div", { class: "muted" }, `grows with your ${line.name} work`))),
                ),
          ),
        ),
        h("div", { class: "hint" }, 'Nothing to click here. Change the figure in the chat: "make my character a Robot". You keep your level and every item.'),
      ),
    ),
  );
}
