import { visibleProjects } from "../format.js";
import type { GameState, Group, Project } from "../types.js";
import { priorityIds } from "./bounty-model.js";

/** Pure parts of the table layout of Main: the numbers, the rows and their texts. No DOM here, so tests run in node. */

export type Trend = { text: string; direction: "up" | "down" | "flat" | "none" };

export const NO_VALUE = "–";

export function trend(last: number | undefined, previous: number | undefined): Trend {
  if (last === undefined || previous === undefined) return { text: NO_VALUE, direction: "none" };
  if (previous === 0) return { text: last > 0 ? "new" : NO_VALUE, direction: "none" };
  const change = Math.round(((last - previous) / previous) * 100);
  if (change === 0) return { text: "0%", direction: "flat" };
  return change > 0 ? { text: `+${change}%`, direction: "up" } : { text: `${change}%`, direction: "down" };
}

/** The plain average of the groups' momentum, so a quiet area of life pulls the number down. Null with no groups. */
export function overallMomentum(groups: readonly Pick<Group, "momentum">[]): number | null {
  if (groups.length === 0) return null;
  return Math.round(groups.reduce((sum, g) => sum + g.momentum, 0) / groups.length);
}

export type Tile = { label: string; value: string; detail: string };

const count = (value: number | undefined) => (value === undefined ? NO_VALUE : String(value));

export function tiles(state: GameState): Tile[] {
  const { player, bounties } = state;
  const momentum = overallMomentum(state.groups);
  return [
    { label: "XP today", value: count(player.xpToday), detail: `${player.streakDays}-day streak` },
    { label: "XP 7 days", value: count(player.xp7d), detail: `${player.xp} XP in all` },
    { label: "To next level", value: String(player.xpForNext - player.xpIntoLevel), detail: `${player.xpIntoLevel} / ${player.xpForNext} XP to level ${player.level + 1}` },
    { label: "Momentum", value: momentum === null ? NO_VALUE : `${momentum}%`, detail: "average of the groups" },
    { label: "On you", value: String(bounties?.totals.open ?? 0), detail: `${bounties?.totals.waiting ?? 0} waiting` },
  ];
}

export type ChartBar = { date: string; xp: number; height: number; title: string };

/** Bar heights in percent of the best day. A day with XP keeps a visible bar. */
export function chartBars(days: GameState["xpByDay"]): ChartBar[] {
  const best = Math.max(0, ...(days ?? []).map((d) => d.xp));
  return (days ?? []).map(({ date, xp }) => ({ date, xp, height: xp > 0 && best > 0 ? Math.max(3, Math.round((xp / best) * 100)) : 0, title: `${date}: ${xp} XP` }));
}

export type ProjectRow = { project: Project; priority: boolean; onYou: number; trend: Trend };

/** The rows keep the order of the state, which already puts priority projects first inside their group. */
export function projectRows(state: GameState, filter: string | null, priorityOnly: boolean): ProjectRow[] {
  const priority = priorityIds(state);
  return visibleProjects(state, filter)
    .filter((p) => !priorityOnly || priority.has(p.id))
    .map((project) => ({ project, priority: project.priority === true, onYou: project.ownerTasksOpen ?? 0, trend: trend(project.xp7d, project.xpPrev7d) }));
}
