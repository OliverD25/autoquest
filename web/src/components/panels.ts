import { h, type Child } from "../dom.js";
import { IDLE_DAYS, formatTime, groupName, percent, plural, projectName } from "../format.js";
import type { Boss, GameState, Group, StateTask } from "../types.js";
import { groupHref, projectHref } from "../router.js";
import { safeHref } from "../format.js";
import { pressable, stretchLink } from "./click.js";
import { bar } from "./project-card.js";
import { characterTile } from "./character-tile.js";

export function panel(title: string, className: string, ...body: Child[]): HTMLElement {
  return h("section", { class: `panel ${className}`.trim() }, h("h2", {}, title), body);
}

let shownXpPercent: number | null = null;

/** The XP bar grows from where it was to where it is now. The screen is redrawn on every update, so the old width is kept here. */
function xpBar(xp: number, needed: number): HTMLElement {
  const node = bar(xp, needed, "big");
  const fill = node.firstElementChild as HTMLElement | null;
  const target = percent(xp, needed);
  const from = shownXpPercent;
  shownXpPercent = target;
  if (fill && from !== null && from < target) {
    fill.style.width = `${from}%`;
    requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.width = `${target}%`)));
  }
  return node;
}

export function hudPanel(state: GameState): HTMLElement {
  const { player } = state;
  return h(
    "section",
    { class: "panel hud clickable" },
    characterTile(state),
    h(
      "div",
      { class: "xp" },
      h(
        "div",
        { class: "row" },
        stretchLink("#/world", `Level ${player.level}`),
        h("span", {}, `${player.xpIntoLevel} / ${player.xpForNext} XP to level ${player.level + 1}`),
        h("span", { class: "pink" }, "next upgrade: ???"),
      ),
      xpBar(player.xpIntoLevel, player.xpForNext),
    ),
    h("div", { class: "tag" }, `${player.streakDays}-day streak`),
    h("div", { class: "muted" }, `${plural(state.groups.length, "group")} · ${plural(state.projects.length, "project")}`),
  );
}

export function effectsPanel(state: GameState): HTMLElement {
  const rusty = state.projects.flatMap((p) => p.effects.filter((e) => e.id === "rusty").map((e) => ({ ...e, label: `${e.label}: ${p.name}`, projectId: p.id as string | null })));
  const all = [...state.player.effects.map((e) => ({ ...e, projectId: null as string | null })), ...rusty];
  return panel(
    "Effects",
    "",
    ...(all.length === 0
      ? [h("div", { class: "muted" }, "No effects right now")]
      : all.map((e) => {
          const label = h("span", { class: e.id === "rusty" ? "pink" : "accent" }, e.label);
          return h("div", { class: e.projectId ? "clickable item" : "" }, e.projectId ? stretchLink(projectHref(e.projectId), label) : label, h("div", { class: "muted" }, e.detail));
        })),
  );
}

type Proof = { proof?: "link" | "word"; link?: string; note?: boolean; rewarded?: "judge" };

/**
 * Marks of a win on a code project: a Proof chip when it has a link, "by word" on a note that earned nothing,
 * and "judge" on a note the judge rewarded.
 */
export function proofMarks(item: Proof): HTMLElement | null {
  const href = safeHref(item.link);
  const marks = [
    href ? h("a", { class: "linkbtn", href, target: "_blank", rel: "noopener noreferrer" }, "Proof") : null,
    item.note && !item.rewarded ? h("span", { class: "tag word", title: "No link, so no XP unless the judge rewards it" }, "by word") : null,
    item.rewarded ? h("span", { class: "tag judge", title: "The judge gave this note its XP" }, "judge") : null,
  ].filter((m): m is HTMLElement => m !== null);
  return marks.length > 0 ? h("div", { class: "marks" }, marks) : null;
}

function groupItem(group: Group, active: boolean, onPick: (id: string | null) => void): HTMLElement {
  const idle = group.idleDays !== null && group.idleDays >= IDLE_DAYS;
  const tile = h(
    "div",
    { class: `group-item${idle ? " idle" : ""}${active ? " active" : ""}`, "data-group": group.id },
    h("div", { class: "row" }, h("strong", {}, group.name), h("span", { class: "muted" }, `Level ${group.level}`)),
    h("div", { class: "muted" }, `${plural(group.projectCount, "project")} · Signal ${group.momentum}`),
    idle ? h("div", { class: "pink" }, `Idle for ${plural(group.idleDays ?? 0, "day")}`) : null,
  );
  return pressable(tile, () => onPick(active ? null : group.id), active);
}

export function groupsStrip(state: GameState, filter: string | null, onPick: (id: string | null) => void): HTMLElement {
  return h("div", { class: "stack" }, h("div", { class: "section-title" }, "Groups"), h("div", { class: "groups-strip" }, state.groups.map((g) => groupItem(g, g.id === filter, onPick))));
}

function taskLine(state: GameState, task: StateTask): HTMLElement {
  const parts = [task.projectId ? projectName(state, task.projectId) : groupName(state, task.group)];
  if (task.minutes !== null) parts.push(`${task.minutes} min`);
  if (task.due !== null) parts.push(`due ${task.due}`);
  const href = task.projectId ? projectHref(task.projectId) : groupHref(task.group);
  return h(
    "div",
    { class: "list-item clickable item" },
    h("div", {}, h("div", {}, stretchLink(href, task.title)), h("div", { class: "muted" }, parts.filter(Boolean).join(" · "))),
    h("div", { class: "marks" }, proofMarks(task), task.xp !== null ? h("span", { class: "xp" }, `+${task.xp}`) : null),
  );
}

export function taskSection(state: GameState, title: string, tasks: StateTask[], note = ""): HTMLElement {
  const minutes = tasks.reduce((sum, t) => sum + (t.minutes ?? 0), 0);
  const summary = note || `${plural(tasks.length, "task")}${minutes > 0 ? ` · about ${minutes} min` : ""}`;
  return h(
    "div",
    { class: "stack", "data-tasks": title },
    h("div", { class: "row" }, h("span", { class: "section-title" }, title), h("span", { class: "muted" }, summary)),
    tasks.length === 0 ? h("div", { class: "muted" }, "Nothing here") : tasks.map((t) => taskLine(state, t)),
  );
}

export function filterTasks(state: GameState, filter: string | null) {
  const keep = (t: StateTask) => filter === null || t.group === filter;
  return { now: state.tasks.now.filter(keep), next: state.tasks.next.filter(keep), doneToday: state.tasks.doneToday.filter(keep) };
}

export function tasksPanel(state: GameState, filter: string | null): HTMLElement {
  const tasks = filterTasks(state, filter);
  return panel("Tasks", "", taskSection(state, "Now", tasks.now), taskSection(state, "Next", tasks.next), taskSection(state, "Done today", tasks.doneToday));
}

function bossBlock(state: GameState, boss: Boss): HTMLElement {
  return h(
    "div",
    { class: "stack clickable item" },
    h("div", { class: "muted" }, stretchLink(projectHref(boss.projectId), projectName(state, boss.projectId))),
    h("div", {}, h("strong", {}, boss.name)),
    h("div", { class: "muted" }, boss.goal),
    bar(boss.pointsMet, boss.pointsTotal, "pink big"),
    h("div", { class: "row" }, h("span", {}, `${boss.pointsMet} of ${boss.pointsTotal} points`), h("span", { class: "muted" }, `${boss.tasksDone} of ${boss.tasksTotal} tasks`)),
  );
}

export function bossesPanel(state: GameState, filter: string | null): HTMLElement {
  const inGroup = (b: Boss) => filter === null || state.projects.find((p) => p.id === b.projectId)?.group === filter;
  const bosses = state.bosses.filter(inGroup);
  return panel("Bosses", "boss", ...(bosses.length === 0 ? [h("div", { class: "muted" }, "No boss fight is active")] : bosses.map((b) => bossBlock(state, b))));
}

export function logPanel(state: GameState): HTMLElement {
  const entries = [...state.log].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  return panel(
    "Log",
    "",
    ...(entries.length === 0
      ? [h("div", { class: "muted" }, "No events yet")]
      : entries.map((e) =>
          h(
            "div",
            { class: `list-item${e.projectId ? " clickable item" : ""}` },
            h(
              "div",
              {},
              h("div", {}, e.projectId ? stretchLink(projectHref(e.projectId), projectName(state, e.projectId)) : h("span", { class: "muted" }, projectName(state, e.projectId)), " ", e.questName ?? e.title),
              h("div", { class: "muted" }, e.questName ? `${e.title} · ${formatTime(e.at)}` : formatTime(e.at)),
            ),
            h("div", { class: "marks" }, proofMarks(e), h("span", { class: "xp" }, `+${e.xp} XP`)),
          ),
        )),
  );
}

export function judgePanel(state: GameState): HTMLElement | null {
  if (!state.judge) return null;
  return panel(`Judge recap · ${state.judge.lastDay}`, "", h("div", {}, state.judge.recap), h("div", { class: "accent" }, `+${state.judge.bonus} XP bonus`));
}

