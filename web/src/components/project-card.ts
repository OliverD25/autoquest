import { h } from "../dom.js";
import { projectHref } from "../router.js";
import { stretchLink } from "./click.js";
import { growsLabel, IDLE_DAYS, percent, plural, safeHref } from "../format.js";
import type { Project } from "../types.js";
import { bountiesHash, tasksOnYou } from "../views/bounty-model.js";

const LINKS: Array<{ key: keyof Project["links"]; label: string }> = [
  { key: "roadmapBoard", label: "Roadmap board" },
  { key: "notionDesk", label: "Notion desk" },
  { key: "chat", label: "Chat" },
  { key: "repo", label: "Repo" },
];

export function jumpLinks(project: Project): HTMLElement | null {
  const links = LINKS.flatMap(({ key, label }) => {
    const href = safeHref(project.links[key]);
    return href ? [h("a", { class: "linkbtn", href, target: "_blank", rel: "noopener noreferrer" }, label)] : [];
  });
  return links.length > 0 ? h("div", { class: "wrap" }, links) : null;
}

export function bar(value: number, total: number, extra = ""): HTMLElement {
  return h("div", { class: `bar ${extra}`.trim() }, h("span", { style: `width:${percent(value, total)}%` }));
}

function stageBlock(project: Project): HTMLElement[] {
  if (project.kind === "plain") return [h("div", { class: "muted" }, "No code: tasks only")];
  if (project.currentStages.length === 0) return [h("div", { class: "muted" }, "No current stage")];
  return project.currentStages.map((stage) =>
    h(
      "div",
      { class: "stage" },
      h("div", {}, h("div", { class: "muted" }, "Stage"), h("div", {}, stage.name)),
      h("div", { class: "row" }, h("span", { class: "muted" }, "Stage points"), h("span", {}, `${stage.pointsMet} of ${stage.pointsTotal} done`)),
      bar(stage.pointsMet, stage.pointsTotal),
    ),
  );
}

/** The owner's open tasks in the project's my-tasks file, as a link to its bounties; or the clean desk flag. */
function ownerTasks(project: Project): HTMLElement | null {
  const open = project.ownerTasksOpen ?? 0;
  if (open > 0) return h("a", { class: "linkbtn tasks-on-you", href: bountiesHash({ project: project.id }) }, tasksOnYou(open));
  return project.deskClear === true ? h("span", { class: "tag clean" }, "clean desk") : null;
}

/** With `opened` the whole card is one link to the project in the world (the side card in the world is not: it is already there). */
export function projectCard(project: Project, groupLabel: string, opened = false, extraLine?: string, toolLines: readonly string[] = []): HTMLElement {
  const rusty = project.effects.some((e) => e.id === "rusty");
  const effects = project.effects.map((e) => h("div", { class: `tag ${e.id === "rusty" ? "rusty" : "zone"}`, title: e.detail }, e.label));
  const idle = project.idleDays;
  const foot =
    idle !== null && idle >= IDLE_DAYS
      ? h("span", { class: "pink" }, `Idle for ${plural(idle, "day")}`)
      : project.lastEvent
        ? h("span", { class: "muted" }, `Last: ${project.lastEvent.title}`)
        : h("span", { class: "muted" }, "No activity yet");
  return h(
    "article",
    { class: `panel card${rusty ? " rusty" : ""}${opened ? " clickable" : ""}`, "data-project": project.id },
    h(
      "div",
      { class: "card-head" },
      h("div", { class: "badge" }, `L${project.level}`),
      h("div", { class: "grow" }, h("div", { class: "name" }, opened ? stretchLink(projectHref(project.id), project.name) : project.name), h("div", { class: "muted" }, `Level ${project.level} · ${groupLabel} · ${project.xp} XP`), h("div", { class: "muted" }, `Grows as: ${growsLabel(project.grows)}`), extraLine ? h("div", { class: "muted" }, extraLine) : null, toolLines.map((line) => h("div", { class: "muted tool-line" }, line))),
      project.priority === true ? h("div", { class: "tag prio" }, "priority") : null,
      effects,
    ),
    h("div", {}, h("div", { class: "row" }, h("span", { class: "muted" }, "Signal"), h("span", {}, `${project.momentum} / 100`)), bar(project.momentum, 100)),
    stageBlock(project),
    h("div", {}, h("div", { class: "muted" }, "Next step"), project.nextStep ? h("div", {}, h("div", {}, project.nextStep.text), h("div", { class: "muted" }, project.nextStep.reason)) : h("div", { class: "muted" }, "No next step yet")),
    h("div", { class: "foot" }, h("div", { class: "row" }, foot, ownerTasks(project)), jumpLinks(project)),
  );
}
