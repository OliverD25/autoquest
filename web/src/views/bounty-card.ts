import { jumpLinks } from "../components/project-card.js";
import { h } from "../dom.js";
import type { GameState } from "../types.js";
import { bountyKey, cardText, slotLabel, waitLine, type Bounty, type TodayPick } from "./bounty-model.js";
import { stepsBlock } from "./steps-text.js";

const SVG = "http://www.w3.org/2000/svg";

/** A small key drawn from shapes (a ring and a bit), coloured by the theme through currentColor. */
function keySign(): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 12");
  svg.setAttribute("class", "key-sign");
  svg.setAttribute("aria-hidden", "true");
  const ring = document.createElementNS(SVG, "circle");
  for (const [k, v] of [["cx", "5"], ["cy", "6"], ["r", "3.5"]]) ring.setAttribute(k as string, v as string);
  const bit = document.createElementNS(SVG, "path");
  bit.setAttribute("d", "M8.5 6H22M18 6v4M21 6v3");
  svg.append(ring, bit);
  return svg;
}

export function valuePips(value: number): HTMLElement {
  const pips = [1, 2, 3, 4, 5].map((n) => h("span", { class: `pip${n <= value ? " on" : ""}` }));
  return h("span", { class: "pips", role: "img", "aria-label": `Value ${value} of 5` }, pips);
}

export type CardOptions = { open: boolean; onToggle: () => void };

export function bountyCard(state: GameState, b: Bounty, priority: boolean, options: CardOptions): HTMLElement {
  const key = bountyKey(b);
  const detailId = `bounty-${key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const text = cardText(b, priority);
  const project = state.projects.find((p) => p.id === b.projectId);
  const toggle = h(
    "button",
    { type: "button", class: "bounty-toggle", "aria-expanded": String(options.open), "aria-controls": options.open ? detailId : null, "data-focus-key": key, onclick: options.onToggle },
    h(
      "span",
      { class: "bounty-top" },
      h("span", { class: "bounty-project" }, b.projectName, priority ? h("span", { class: "tag prio" }, "priority") : null),
      b.waiting ? h("span", { class: "bounty-reward locked" }, "locked") : h("span", { class: "bounty-reward" }, `${b.reward} XP`),
    ),
    h("span", { class: "bounty-title" }, b.title),
    b.waiting
      ? h("span", { class: "bounty-line" }, waitLine(b))
      : [
          h("span", { class: "bounty-meta" }, h("span", { class: "muted" }, text.meta), valuePips(b.value)),
          text.reason ? h("span", { class: "bounty-line" }, text.reason) : null,
          text.ruleGuess ? h("span", { class: "bounty-line muted" }, "first guess, not rated yet") : null,
          text.keyLine ? h("span", { class: "bounty-line key-line" }, keySign(), text.keyLine) : null,
        ],
  );
  const detail = options.open
    ? h(
        "div",
        { class: "bounty-detail", id: detailId },
        b.why.trim() ? h("div", {}, h("div", { class: "muted" }, "Why"), h("div", {}, b.why)) : null,
        b.steps.trim() ? stepsBlock(b.steps) : h("div", { class: "muted" }, "No steps written yet."),
        b.doneWhen.trim() ? h("div", {}, h("span", { class: "muted" }, "Done when: "), b.doneWhen) : null,
        project ? jumpLinks(project) : null,
      )
    : null;
  const classes = ["panel", "bounty-card", b.key ? "key" : "", b.waiting ? "waiting" : "", options.open ? "open" : ""].filter(Boolean).join(" ");
  return h("article", { class: classes, "data-bounty": key }, toggle, detail);
}

/** One tile of "Today's three". It is a link to the card, so it also works from Main. */
export function todayTile(pick: TodayPick, href: string): HTMLElement {
  return h(
    "a",
    { class: `today-tile${pick.done ? " done" : ""}`, href, "data-focus-key": `today:${bountyKey(pick)}` },
    h("span", { class: "muted today-slot" }, slotLabel(pick)),
    h("span", { class: "today-title" }, pick.title),
    pick.done ? h("span", { class: "accent" }, `claimed +${pick.xp ?? pick.reward} XP`) : h("span", { class: "bounty-reward small" }, `${pick.reward} XP`),
  );
}
