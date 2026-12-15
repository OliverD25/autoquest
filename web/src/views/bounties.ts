import { h } from "../dom.js";
import type { GameState } from "../types.js";
import { bountyCard, todayTile } from "./bounty-card.js";
import {
  bountiesHash,
  bountyKey,
  bountyScreen,
  MINUTES_FILTERS,
  parseBountyQuery,
  shortDay,
  todayLine,
  totalsLine,
  type BountiesBlock,
  type BountyQuery,
  type MinutesFilter,
} from "./bounty-model.js";

const MINUTES_LABEL: Record<MinutesFilter, string> = { 5: "5 min", 15: "15 min", 30: "30+ min" };

/** The open card of the last drawing, so a new open (a tile, a link, Back) scrolls to its card and a data update does not. */
let lastOpen: string | null = null;
/** The control that had focus before a click redrew the screen, so keyboard users stay where they were. */
let focusAfter: string | null = null;

function go(query: BountyQuery, focusKey: string | null): void {
  focusAfter = focusKey;
  location.hash = bountiesHash(query);
}

function afterDraw(open: string | null): void {
  const scroll = open !== null && open !== lastOpen;
  lastOpen = open;
  const focusKey = focusAfter;
  focusAfter = null;
  if (!scroll && focusKey === null) return;
  queueMicrotask(() => {
    const find = (attr: string, value: string) => [...document.querySelectorAll<HTMLElement>(`[${attr}]`)].find((el) => el.getAttribute(attr) === value);
    if (focusKey !== null) find("data-focus-key", focusKey)?.focus({ preventScroll: true });
    if (scroll) find("data-bounty", open)?.scrollIntoView({ block: "nearest" });
  });
}

function toggleButton(label: string, pressed: boolean, onPress: () => void, focusKey: string): HTMLElement {
  return h("button", { type: "button", class: `chip${pressed ? " active" : ""}`, "aria-pressed": String(pressed), "data-focus-key": focusKey, onclick: onPress }, label);
}

/** "Today's three": the same tiles on the Bounties screen and on Main. */
export function todayBlock(today: BountiesBlock["today"] | null, compact: boolean): HTMLElement | null {
  if (!today) {
    return compact ? null : h("section", { class: "panel today" }, h("div", { class: "row" }, h("h2", { class: "section-title" }, "Today's three")), h("div", { class: "muted" }, "No task waits for you today."));
  }
  return h(
    "section",
    { class: `panel today${compact ? " compact" : ""}`, "aria-label": "Today's three" },
    h("div", { class: "row" }, h("h2", { class: "section-title" }, "Today's three"), h("span", { class: "muted" }, todayLine(today))),
    h("div", { class: "today-tiles" }, today.picks.map((p) => todayTile(p, bountiesHash({ open: bountyKey(p) })))),
  );
}

function filterBar(state: GameState, query: BountyQuery): HTMLElement {
  const base = { ...query, open: null };
  const project = query.project ? (state.projects.find((p) => p.id === query.project)?.name ?? query.project) : null;
  return h(
    "div",
    { class: "wrap bounty-filters", role: "group", "aria-label": "Bounty filters" },
    project
      ? h("button", { type: "button", class: "chip active", "aria-label": `Remove the project filter: ${project}`, "data-focus-key": "f:project", onclick: () => go({ ...base, project: null }, "f:priority") }, `Project: ${project} ×`)
      : null,
    toggleButton("Priority only", query.priority, () => go({ ...base, priority: !query.priority }, "f:priority"), "f:priority"),
    MINUTES_FILTERS.map((m) => toggleButton(MINUTES_LABEL[m], query.min === m, () => go({ ...base, min: query.min === m ? null : m }, `f:min${m}`), `f:min${m}`)),
  );
}

function emptyState(): HTMLElement {
  return h(
    "section",
    { class: "panel" },
    h("div", {}, "No tasks wait for you in your tracked projects."),
    h("div", { class: "muted" }, "AutoQuest reads docs/my-tasks.md of each tracked project at every sync."),
  );
}

export function bountiesView(state: GameState): HTMLElement {
  const query = parseBountyQuery(location.hash);
  const screen = bountyScreen(state, query);
  afterDraw(query.open);
  const cards = [...screen.open, ...screen.waiting].map((b) => {
    const key = bountyKey(b);
    const open = query.open === key;
    return bountyCard(state, b, screen.priority.has(b.projectId), { open, onToggle: () => go({ ...query, open: open ? null : key }, key) });
  });
  const filtered = query.priority || query.min !== null || query.project !== null;
  return h(
    "div",
    { class: "stack bounties" },
    h(
      "div",
      { class: "bounty-head" },
      h("div", { class: "bounty-title-line" }, h("h2", { class: "section-title" }, "Bounties"), h("span", { class: "muted" }, totalsLine(screen.totals))),
      filterBar(state, query),
    ),
    screen.empty ? emptyState() : todayBlock(screen.today, false),
    screen.empty ? null : cards.length > 0 ? h("div", { class: "bounty-grid" }, cards) : h("div", { class: "muted" }, filtered ? "No task matches these filters." : "No open task right now."),
    screen.claimed.length > 0
      ? h(
          "section",
          { class: "panel" },
          h("h2", {}, "Claimed lately"),
          screen.claimed.map((b) =>
            h("div", { class: "list-item" }, h("span", {}, h("span", { class: "claimed-title" }, b.title), h("span", { class: "muted" }, ` · ${b.projectName}`)), h("span", { class: "marks" }, h("span", { class: "xp" }, b.xp !== null ? `+${b.xp} XP` : "claimed"), h("span", { class: "muted" }, shortDay(b.claimedAt)))),
          ),
        )
      : null,
    screen.cleanDesk.length > 0
      ? h(
          "div",
          { class: "bounty-grid" },
          screen.cleanDesk.map((p) => h("div", { class: "panel clean-desk" }, h("div", {}, h("strong", {}, p.name), h("span", { class: "accent" }, " · clean desk")), h("div", { class: "muted" }, "No task waits for you here."))),
        )
      : null,
  );
}
