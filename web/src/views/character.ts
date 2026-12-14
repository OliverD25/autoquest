import type { FigureId } from "../../../src/core/character.js";
import { figureChoice } from "../character/choice.js";
import { visualLevel } from "../character/figures.js";
import { itemName, placedItems } from "../character/items.js";
import { itemRows } from "../character/items-panel.js";
import { type ItemLine, type ItemStep, itemRevealLine, readItems } from "../character/items-state.js";
import { itemsNow, revealPlaying, setRevealListener, skipReveal, syncReveal } from "../character/reveal-play.js";
import { mountCharacter } from "../character/slot.js";
import { isBigLevel, nextUpgradeText, revealLine, slotLabel, upgradeSlots, type UpgradeSlot } from "../character/upgrades.js";
import { itemPicture } from "../components/item-picture.js";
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
type Live = { row: HTMLElement; next: HTMLElement; line: HTMLElement; skip: HTMLElement; flash: HTMLElement; items: HTMLElement };

/** What the panel of items needs to know: the lines, and whether items may show at all (demo and spoil show none). */
type ItemsContext = { lines: ItemLine[]; revealed: () => Record<string, number>; hidden: boolean };

function fillItems(box: HTMLElement, ctx: ItemsContext): void {
  clear(box);
  if (ctx.lines.length === 0) return void box.appendChild(h("div", { class: "muted" }, "No lines yet"));
  for (const row of itemRows(ctx.lines, ctx.revealed(), ctx.hidden)) {
    const picture = row.name === null ? h("div", { class: "item-box" }, "???") : itemPicture(row.id, row.tier);
    box.appendChild(
      h("div", { class: "item-line" }, picture, h("div", {}, h("div", { class: "item-name" }, row.name ?? row.line), h("div", { class: "muted" }, row.name === null ? row.next : row.label), row.name === null ? null : h("div", { class: "muted" }, row.next))),
    );
  }
}

/** Restarts a CSS animation on a node that stays on the page from one step to the next. */
function replay(node: HTMLElement): void {
  node.classList.remove("play");
  void node.offsetWidth;
  node.classList.add("play");
}

function fill(live: Live, ctx: ItemsContext, figure: FigureId, shown: number, playing: boolean, stepped: boolean, item: ItemStep | null = null): void {
  fillItems(live.items, ctx);
  clear(live.row);
  for (const slot of upgradeSlots(figure, shown)) live.row.appendChild(slotNode(slot, stepped && slot.level === shown));
  live.next.textContent = nextUpgradeText(shown);
  live.skip.hidden = !playing;
  if (stepped) {
    const big = !item && isBigLevel(shown);
    live.line.textContent = item ? itemRevealLine(item.name, itemName(item.id, item.tier)) : revealLine(figure, shown);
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
  const lines: ItemLine[] = (state.character?.lines ?? []).map(({ id, name, level }) => ({ id, name, level }));
  const shown = live ? syncReveal(choice.figure, choice.truth, lines) : visualLevel(choice.level);
  const ctx: ItemsContext = { lines, revealed: live ? itemsNow : readItems, hidden: !live };
  const stage = h("div", { class: "char-stage", role: "img", "aria-label": `${figureName(choice.figure)} figure, drag to turn` });
  mountCharacter(stage, choice.figure, Math.max(1, shown), live ? placedItems(lines, itemsNow()) : []);

  const parts: Live = {
    row: h("div", { class: "upgrade-row" }),
    next: h("div", { class: "muted" }),
    line: h("div", { class: "char-reveal", "aria-live": "polite", hidden: true }),
    skip: h("button", { class: "char-skip", type: "button", hidden: true, onclick: () => skipReveal() }, "Skip"),
    flash: h("div", { class: "char-flash", "aria-hidden": "true" }),
    items: h("div", { class: "item-grid" }),
  };
  fill(parts, ctx, choice.figure, shown, live && revealPlaying(), false);
  setRevealListener(live ? (level, more, stepped, item) => fill(parts, ctx, choice.figure, level, more, stepped, item) : null);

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
        panel("Items from how you work", "char-items", parts.items),
        h("div", { class: "hint" }, 'Nothing to click here. Change the figure in the chat: "make my character a Robot". You keep your level and every item.'),
      ),
    ),
  );
}
