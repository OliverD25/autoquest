import { stretchLink } from "../components/click.js";
import { filterChips } from "../components/filter.js";
import { filterTasks, panel, taskSection } from "../components/panels.js";
import { jumpLinks } from "../components/project-card.js";
import { h } from "../dom.js";
import { groupName, visibleProjects } from "../format.js";
import { projectHref } from "../router.js";
import type { ViewContext } from "./context.js";

export function sessionView(ctx: ViewContext): HTMLElement {
  const { state, filter } = ctx;
  const tasks = filterTasks(state, filter);
  const doneXp = tasks.doneToday.reduce((sum, t) => sum + (t.xp ?? 0), 0);
  const projects = visibleProjects(state, filter);
  const groups = state.groups.filter((g) => projects.some((p) => p.group === g.id));
  return h(
    "div",
    { class: "stack" },
    h("div", { class: "hint" }, "Nothing to type here. Tell your agent in the chat and it appears on this screen."),
    filterChips(state, filter, ctx.setFilter),
    h(
      "div",
      { class: "session-grid" },
      panel("Tasks", "", taskSection(state, "Now", tasks.now), taskSection(state, "Next", tasks.next), taskSection(state, "Done today", tasks.doneToday, `+${doneXp} XP`)),
      panel(
        "Next step per project",
        "",
        h("div", { class: "hint" }, "One step each, from the project's own plan."),
        groups.map((g) =>
          h(
            "div",
            { class: "stack" },
            h("div", { class: "section-title" }, groupName(state, g.id)),
            projects
              .filter((p) => p.group === g.id)
              .map((p) =>
                h(
                  "div",
                  { class: "stack clickable item", "data-project": p.id },
                  h("div", {}, h("strong", {}, stretchLink(projectHref(p.id), p.name))),
                  h("div", {}, p.nextStep ? p.nextStep.text : "No next step yet"),
                  p.currentStage ? h("div", { class: "muted" }, `stage point ${p.currentStage.pointsMet} of ${p.currentStage.pointsTotal}`) : null,
                  jumpLinks(p),
                ),
              ),
          ),
        ),
      ),
    ),
  );
}
