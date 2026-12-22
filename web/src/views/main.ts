import { filterChips } from "../components/filter.js";
import { bossesPanel, effectsPanel, groupsStrip, hudPanel, judgePanel, logPanel, tasksPanel } from "../components/panels.js";
import { projectCard } from "../components/project-card.js";
import { h } from "../dom.js";
import { groupName, visibleProjects } from "../format.js";
import type { ViewContext } from "./context.js";
import { todayBlock } from "./bounties.js";
import { mainHash, mainPriorityOn, priorityIds } from "./bounty-model.js";
import { mainTableView } from "./main-table.js";

/** "Priority only" on Main lives in the address (#/?priority=1), so Back undoes it. Hidden when no project has the mark. */
export function priorityToggle(on: boolean, any: boolean): HTMLElement | null {
  if (!any) return null;
  return h("button", { type: "button", class: `chip${on ? " active" : ""}`, "aria-pressed": String(on), onclick: () => (location.hash = mainHash(!on)) }, "Priority only");
}

/** `worldSlot` is null for a theme with the table layout: that Main has no world. */
export function mainView(ctx: ViewContext, worldSlot: HTMLElement | null): HTMLElement {
  if (!worldSlot) return mainTableView(ctx);
  const { state, filter } = ctx;
  const priority = priorityIds(state);
  const priorityOnly = priority.size > 0 && mainPriorityOn(location.hash);
  const projects = visibleProjects(state, filter).filter((p) => !priorityOnly || priority.has(p.id));
  return h(
    "div",
    { class: "stack" },
    worldSlot,
    hudPanel(state),
    todayBlock(state.bounties && state.bounties.today.picks.length > 0 ? state.bounties.today : null, true),
    h(
      "div",
      { class: "main-grid" },
      h("div", { class: "col-side" }, effectsPanel(state)),
      h(
        "div",
        { class: "col-center" },
        groupsStrip(state, filter, ctx.setFilter),
        h("div", { class: "section-title" }, "Projects"),
        h("div", { class: "wrap" }, filterChips(state, filter, ctx.setFilter), priorityToggle(priorityOnly, priority.size > 0)),
        h("div", { class: "cards" }, projects.map((p) => projectCard(p, groupName(state, p.group), true))),
      ),
      h("div", { class: "col-right" }, bossesPanel(state, filter), tasksPanel(state, filter), logPanel(state)),
    ),
    judgePanel(state),
  );
}
