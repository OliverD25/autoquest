import { filterTasks, proofMarks } from "../components/panels.js";
import { h } from "../dom.js";
import { formatTime, groupName, projectName } from "../format.js";
import { groupHref, projectHref } from "../router.js";
import type { Boss, GameState, StateTask } from "../types.js";
import { dataTable, type Column } from "./table.js";

type LaneTask = { lane: "Now" | "Next" | "Done today"; task: StateTask };
type Effect = { label: string; detail: string; projectId: string | null };

function taskTable(state: GameState, filter: string | null): HTMLElement {
  const lanes = filterTasks(state, filter);
  const rows: LaneTask[] = [
    ...lanes.now.map((task) => ({ lane: "Now" as const, task })),
    ...lanes.next.map((task) => ({ lane: "Next" as const, task })),
    ...lanes.doneToday.map((task) => ({ lane: "Done today" as const, task })),
  ];
  const columns: Column<LaneTask>[] = [
    { label: "Lane", cell: (r) => r.lane },
    { label: "Task", wide: true, cell: (r) => h("a", { href: r.task.projectId ? projectHref(r.task.projectId) : groupHref(r.task.group) }, r.task.title) },
    { label: "Project or group", cell: (r) => (r.task.projectId ? projectName(state, r.task.projectId) : groupName(state, r.task.group)) },
    { label: "Minutes", num: true, cell: (r) => r.task.minutes ?? "–" },
    { label: "Due", num: true, cell: (r) => r.task.due ?? "–" },
    { label: "XP", num: true, cell: (r) => (r.task.xp === null ? "–" : `+${r.task.xp}`) },
    { label: "Proof", cell: (r) => proofMarks(r.task) },
  ];
  return dataTable("Tasks", columns, rows);
}

function bossTable(state: GameState, filter: string | null): HTMLElement {
  const rows = state.bosses.filter((b) => filter === null || state.projects.find((p) => p.id === b.projectId)?.group === filter);
  const columns: Column<Boss>[] = [
    { label: "Boss", wide: true, cell: (b) => h("span", { title: b.goal }, b.name) },
    { label: "Project", cell: (b) => h("a", { href: projectHref(b.projectId) }, projectName(state, b.projectId)) },
    { label: "Points", num: true, cell: (b) => `${b.pointsMet}/${b.pointsTotal}` },
    { label: "Tasks", num: true, cell: (b) => `${b.tasksDone}/${b.tasksTotal}` },
  ];
  return dataTable("Bosses", columns, rows, { empty: "No boss fight is active" });
}

function effectTable(state: GameState): HTMLElement {
  const rows: Effect[] = [
    ...state.player.effects.map((e) => ({ label: e.label, detail: e.detail, projectId: null })),
    ...state.projects.flatMap((p) => p.effects.filter((e) => e.id === "rusty").map((e) => ({ label: `${e.label}: ${p.name}`, detail: e.detail, projectId: p.id }))),
  ];
  const columns: Column<Effect>[] = [
    { label: "Effect", cell: (e) => (e.projectId ? h("a", { href: projectHref(e.projectId) }, e.label) : e.label) },
    { label: "Detail", wide: true, cell: (e) => e.detail },
  ];
  return dataTable("Effects", columns, rows, { empty: "No effects right now" });
}

function logTable(state: GameState): HTMLElement {
  const rows = [...state.log].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  const columns: Column<GameState["log"][number]>[] = [
    { label: "When", num: true, cell: (e) => formatTime(e.at) },
    { label: "Project", cell: (e) => (e.projectId ? h("a", { href: projectHref(e.projectId) }, projectName(state, e.projectId)) : "") },
    { label: "What", wide: true, cell: (e) => (e.questName ? h("span", { title: e.title }, e.questName) : e.title) },
    { label: "Proof", cell: (e) => proofMarks(e) },
    { label: "XP", num: true, cell: (e) => `+${e.xp}` },
  ];
  return dataTable("Log", columns, rows, { empty: "No events yet" });
}

export function activityTables(state: GameState, filter: string | null): HTMLElement {
  return h("div", { class: "dash-grid" }, taskTable(state, filter), bossTable(state, filter), logTable(state), effectTable(state));
}
