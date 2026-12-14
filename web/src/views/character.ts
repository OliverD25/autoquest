import { figureChoice } from "../character/choice.js";
import { DESIGNED_MAX, visualLevel } from "../character/figures.js";
import { mountCharacter } from "../character/slot.js";
import { nextUpgradeLevel, slotLabel, upgradeSlots, type UpgradeSlot } from "../character/upgrades.js";
import { bar } from "../components/project-card.js";
import { panel } from "../components/panels.js";
import { h } from "../dom.js";
import type { GameState } from "../types.js";

function figureName(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

function slotNode(slot: UpgradeSlot): HTMLElement {
  const revealed = slot.state === "revealed";
  return h(
    "div",
    { class: `upgrade-slot ${slot.state}${slot.big ? " big" : ""}`, "data-level": slot.level },
    h("div", { class: "slot-level" }, slotLabel(slot)),
    h("div", { class: revealed ? "slot-name" : "slot-secret" }, revealed ? slot.name : "???"),
  );
}

export function characterView(state: GameState): HTMLElement {
  const { player } = state;
  const choice = figureChoice(state, location.search);
  const shown = visualLevel(choice.level);
  const stage = h("div", { class: "char-stage", role: "img", "aria-label": `${figureName(choice.figure)} figure, drag to turn` });
  mountCharacter(stage, choice.figure, shown);
  const revealed = Math.min(Math.max(0, Math.floor(choice.level)), DESIGNED_MAX);
  const lines = state.character?.lines ?? [];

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
        h("div", { class: "char-caption" }, h("div", { class: "section-title" }, "Your character"), h("div", { class: "char-name" }, figureName(choice.figure).toUpperCase())),
        h("div", { class: "char-drag" }, "drag to turn"),
      ),
      h(
        "div",
        { class: "char-panels" },
        panel(
          "Level",
          "",
          h("div", { class: "char-level" }, h("span", { class: "char-lvl" }, `LVL ${player.level}`), bar(player.xpIntoLevel, player.xpForNext, "big"), h("span", { class: "muted" }, `${player.xpIntoLevel} / ${player.xpForNext} XP`)),
        ),
        panel(
          "Upgrades by level",
          "",
          h("div", { class: "upgrade-row" }, upgradeSlots(choice.figure, choice.level).map(slotNode)),
          h("div", { class: "muted" }, `Next upgrade at level ${nextUpgradeLevel(revealed)}. Nobody tells you what it is. Every fifth level changes the whole figure.`),
        ),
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
