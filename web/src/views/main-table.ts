import { characterTile } from "../components/character-tile.js";
import { filterChips } from "../components/filter.js";
import { judgePanel } from "../components/panels.js";
import { jumpLinks } from "../components/project-card.js";
import { h, type Child } from "../dom.js";
import { IDLE_DAYS, plural } from "../format.js";
import { projectHref } from "../router.js";
import type { GameState, Project } from "../types.js";
import { bountiesHash, bountyKey, mainPriorityOn, priorityIds, slotLabel, tasksOnYou, todayLine } from "./bounty-model.js";
import type { ViewContext } from "./context.js";
import { priorityToggle } from "./main.js";
import { activityTables } from "./main-table-activity.js";
import { chartBars, projectRows, tiles, type ProjectRow } from "./table-model.js";
import { dataTable, type Column } from "./table.js";

function playerLine(state: GameState): HTMLElement {
  const { player } = state;
  return h(
    "div",
    { class: "dash-player" },
    characterTile(state),
    h("a", { href: "#/world" }, `Level ${player.level}`),
    h("span", { class: "muted" }, "next upgrade: ???"),
    h("span", { class: "muted" }, `${plural(state.groups.length, "group")} · ${plural(state.projects.length, "project")}`),
  );
}

function tileRow(state: GameState): HTMLElement {
  return h(
    "div",
    { class: "dash-tiles" },
    tiles(state).map((t) => h("div", { class: "dash-tile" }, h("div", { class: "dash-label" }, t.label), h("div", { class: "dash-value" }, t.value), h("div", { class: "muted" }, t.detail))),
  );
}

function chart(state: GameState): HTMLElement {
  const bars = chartBars(state.xpByDay);
  const summary = bars.map((b) => b.title).join(", ");
  return h(
    "section",
    { class: "panel dash-chart" },
    h("h2", {}, "XP per day, last 14 days"),
    bars.length === 0
      ? h("div", { class: "muted" }, "No XP history yet")
      : h(
          "div",
          { class: "dash-bars", role: "img", "aria-label": `XP per day. ${summary}` },
          bars.map((b) => h("div", { class: "dash-bar", title: b.title }, h("span", { style: `height:${b.height}%` }))),
        ),
    bars.length === 0 ? null : h("div", { class: "row muted" }, h("span", {}, bars[0]!.date), h("span", {}, bars.at(-1)!.date)),
  );
}

function stageCell(project: Project): Child {
  if (project.kind === "plain") return h("span", { class: "muted" }, "tasks only");
  if (project.currentStages.length === 0) return h("span", { class: "muted" }, "none");
  return project.currentStages.map((s) => h("div", {}, `${s.name} `, h("span", { class: "dash-num muted" }, `${s.pointsMet}/${s.pointsTotal}`)));
}

function nameCell(row: ProjectRow): Child {
  const { project } = row;
  const last = project.lastEvent ? `Last: ${project.lastEvent.title}` : "No activity yet";
  const idle = project.idleDays !== null && project.idleDays >= IDLE_DAYS;
  return [
    h("a", { href: projectHref(project.id), title: last }, project.name),
    row.priority ? h("span", { class: "dash-badge prio" }, "priority") : null,
    project.effects.map((e) => h("span", { class: `dash-badge ${e.id === "rusty" ? "rusty" : "zone"}`, title: e.detail }, e.label)),
    idle ? h("span", { class: "dash-badge rusty" }, `Idle for ${plural(project.idleDays ?? 0, "day")}`) : null,
  ];
}

function onYouCell(row: ProjectRow): Child {
  if (row.onYou > 0) return h("a", { href: bountiesHash({ project: row.project.id }) }, tasksOnYou(row.onYou));
  return row.project.deskClear === true ? h("span", { class: "dash-up" }, "clean desk") : h("span", { class: "muted" }, "0");
}

function projectTable(state: GameState, rows: ProjectRow[], groupLabel: (id: string) => string): HTMLElement {
  const columns: Column<ProjectRow>[] = [
    { label: "Project", cell: nameCell },
    { label: "Group", cell: (r) => groupLabel(r.project.group) },
    { label: "Lvl", num: true, cell: (r) => r.project.level },
    { label: "XP", num: true, cell: (r) => r.project.xp },
    { label: "XP 7d", num: true, cell: (r) => r.project.xp7d ?? "–" },
    { label: "Trend", num: true, cell: (r) => h("span", { class: `dash-${r.trend.direction}` }, r.trend.text) },
    { label: "Momentum", num: true, cell: (r) => `${r.project.momentum}%` },
    { label: "Stage", cell: (r) => stageCell(r.project) },
    { label: "On you", num: true, cell: onYouCell },
    { label: "Next step", wide: true, cell: (r) => (r.project.nextStep ? h("span", { title: r.project.nextStep.reason }, r.project.nextStep.text) : h("span", { class: "muted" }, "No next step yet")) },
    { label: "Links", cell: (r) => jumpLinks(r.project) },
  ];
  return dataTable("Projects", columns, rows, { empty: state.projects.length === 0 ? "No project is tracked yet" : "No project matches this filter", rowAttrs: (r) => ({ "data-project": r.project.id }) });
}

function todayTable(state: GameState): HTMLElement | null {
  const today = state.bounties?.today;
  if (!today || today.picks.length === 0) return null;
  const columns: Column<(typeof today.picks)[number]>[] = [
    { label: "Slot", cell: (p) => slotLabel(p) },
    { label: "Title", wide: true, cell: (p) => h("a", { href: bountiesHash({ open: bountyKey(p) }), class: p.done ? "dash-done" : "" }, p.title) },
    { label: "Project", cell: (p) => p.projectName },
    { label: "Minutes", num: true, cell: (p) => p.minutes },
    { label: "Reward XP", num: true, cell: (p) => p.reward },
    { label: "Done", cell: (p) => (p.done ? h("span", { class: "dash-up" }, `claimed +${p.xp ?? p.reward} XP`) : h("span", { class: "muted" }, "open")) },
  ];
  return dataTable("Today's three", columns, today.picks, { note: todayLine(today) });
}

function groupTable(state: GameState, filter: string | null, onPick: (id: string | null) => void): HTMLElement {
  const columns: Column<GameState["groups"][number]>[] = [
    {
      label: "Group",
      cell: (g) => h("button", { type: "button", class: `dash-pick${g.id === filter ? " active" : ""}`, "aria-pressed": String(g.id === filter), onclick: () => onPick(g.id === filter ? null : g.id) }, g.name),
    },
    { label: "Lvl", num: true, cell: (g) => g.level },
    { label: "XP", num: true, cell: (g) => g.xp },
    { label: "Momentum", num: true, cell: (g) => `${g.momentum}%` },
    { label: "Idle days", num: true, cell: (g) => (g.idleDays === null ? "–" : h("span", { class: g.idleDays >= IDLE_DAYS ? "dash-down" : "" }, g.idleDays)) },
    { label: "Projects", num: true, cell: (g) => g.projectCount },
    { label: "Open tasks", num: true, cell: (g) => g.openTasks },
  ];
  return dataTable("Groups", columns, state.groups, { empty: "No group yet", rowAttrs: (g) => ({ "data-group": g.id }) });
}

/** The table layout of Main: numbers and rows first, no 3D world. A theme picks it in THEME_LAYOUTS. */
export function mainTableView(ctx: ViewContext): HTMLElement {
  const { state, filter } = ctx;
  const priority = priorityIds(state);
  const priorityOnly = priority.size > 0 && mainPriorityOn(location.hash);
  const groupLabel = (id: string) => state.groups.find((g) => g.id === id)?.name ?? id;
  return h(
    "div",
    { class: "stack dash" },
    playerLine(state),
    tileRow(state),
    chart(state),
    h("div", { class: "wrap" }, filterChips(state, filter, ctx.setFilter), priorityToggle(priorityOnly, priority.size > 0)),
    projectTable(state, projectRows(state, filter, priorityOnly), groupLabel),
    todayTable(state),
    groupTable(state, filter, ctx.setFilter),
    activityTables(state, filter),
    judgePanel(state),
  );
}
