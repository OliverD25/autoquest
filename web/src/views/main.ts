import { filterChips } from "../components/filter.js";
import { bossesPanel, effectsPanel, groupsStrip, hudPanel, judgePanel, logPanel, tasksPanel } from "../components/panels.js";
import { projectCard } from "../components/project-card.js";
import { h } from "../dom.js";
import { groupName, visibleProjects } from "../format.js";
import type { ViewContext } from "./context.js";

export function mainView(ctx: ViewContext, worldSlot: HTMLElement): HTMLElement {
  const { state, filter } = ctx;
  const projects = visibleProjects(state, filter);
  return h(
    "div",
    { class: "stack" },
    worldSlot,
    hudPanel(state),
    h(
      "div",
      { class: "main-grid" },
      h("div", { class: "col-side" }, effectsPanel(state)),
      h(
        "div",
        { class: "col-center" },
        groupsStrip(state, filter, ctx.setFilter),
        h("div", { class: "section-title" }, "Projects"),
        filterChips(state, filter, ctx.setFilter),
        h("div", { class: "cards" }, projects.map((p) => projectCard(p, groupName(state, p.group), true))),
      ),
      h("div", { class: "col-right" }, bossesPanel(state, filter), tasksPanel(state, filter), logPanel(state)),
    ),
    judgePanel(state),
  );
}
