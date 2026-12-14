import type { GameState, Project } from "./types.js";

export type Change =
  | { kind: "xp"; projectId: string; name: string; amount: number }
  | { kind: "level"; projectId: string; name: string; level: number }
  | { kind: "point"; projectId: string; name: string; count: number }
  | { kind: "effect"; projectId: string; name: string; label: string; appeared: boolean }
  | { kind: "group-xp"; groupId: string; name: string; amount: number }
  | { kind: "other-xp"; amount: number }
  | { kind: "player-level"; level: number }
  | { kind: "new-project"; projectId: string; name: string }
  | { kind: "removed-project"; projectId: string; name: string }
  /** Not from a state diff: the world raises it when a hidden extra is revealed. */
  | { kind: "extra"; projectId: string; name: string };

function pointsMet(project: Project): number {
  return project.currentStages.reduce((sum, s) => sum + s.pointsMet, 0);
}

/**
 * What moved between two states, per project. The first state after a page load has nothing to compare, so it returns nothing.
 * A level up replaces the plain XP change of the same project: it already says more.
 */
export function diffStates(previous: GameState | null, next: GameState): Change[] {
  if (!previous) return [];
  const before = new Map(previous.projects.map((p) => [p.id, p]));
  const after = new Set(next.projects.map((p) => p.id));
  const changes: Change[] = [];
  for (const project of next.projects) {
    const old = before.get(project.id);
    const { id: projectId, name } = project;
    if (!old) {
      changes.push({ kind: "new-project", projectId, name });
      continue;
    }
    if (project.level > old.level) changes.push({ kind: "level", projectId, name, level: project.level });
    else if (project.xp > old.xp) changes.push({ kind: "xp", projectId, name, amount: project.xp - old.xp });
    const ticked = pointsMet(project) - pointsMet(old);
    if (ticked > 0) changes.push({ kind: "point", projectId, name, count: ticked });
    const oldEffects = new Set(old.effects.map((e) => e.id));
    const newEffects = new Set(project.effects.map((e) => e.id));
    for (const e of project.effects) if (!oldEffects.has(e.id)) changes.push({ kind: "effect", projectId, name, label: e.label, appeared: true });
    for (const e of old.effects) if (!newEffects.has(e.id)) changes.push({ kind: "effect", projectId, name, label: e.label, appeared: false });
  }
  for (const old of previous.projects) if (!after.has(old.id)) changes.push({ kind: "removed-project", projectId: old.id, name: old.name });
  return [...playerChanges(previous, next), ...changes, ...xpWithoutProject(previous, next)];
}

function playerChanges(previous: GameState, next: GameState): Change[] {
  return next.player.level > previous.player.level ? [{ kind: "player-level", level: next.player.level }] : [];
}

/**
 * XP that no project explains. A group's own XP is what its group total gained beyond its projects.
 * Whatever the player total gained beyond projects and groups (a judge bonus, for example) is plain XP.
 */
function xpWithoutProject(previous: GameState, next: GameState): Change[] {
  const before = new Map(previous.projects.map((p) => [p.id, p.xp]));
  const projectDelta = new Map<string, number>();
  for (const p of next.projects) projectDelta.set(p.group, (projectDelta.get(p.group) ?? 0) + Math.max(0, p.xp - (before.get(p.id) ?? p.xp)));
  const out: Change[] = [];
  let explained = 0;
  for (const old of previous.groups) {
    const group = next.groups.find((g) => g.id === old.id);
    if (!group) continue;
    const own = group.xp - old.xp - (projectDelta.get(group.id) ?? 0);
    if (own > 0) out.push({ kind: "group-xp", groupId: group.id, name: group.name, amount: own });
    explained += Math.max(0, own);
  }
  let byProjects = 0;
  for (const value of projectDelta.values()) byProjects += value;
  const rest = next.player.xp - previous.player.xp - byProjects - explained;
  if (rest > 0) out.push({ kind: "other-xp", amount: rest });
  return out;
}

export function describeChange(change: Change): string {
  switch (change.kind) {
    case "xp":
      return `${change.name}: +${change.amount} XP`;
    case "level":
      return `${change.name} reached level ${change.level}`;
    case "point":
      return change.count === 1 ? `Stage point met: ${change.name}` : `${change.count} stage points met: ${change.name}`;
    case "effect":
      return change.appeared ? `${change.name} is now ${change.label}` : `${change.name} is no longer ${change.label}`;
    case "group-xp":
      return `${change.name}: +${change.amount} XP`;
    case "other-xp":
      return `+${change.amount} XP`;
    case "player-level":
      return `You reached level ${change.level}`;
    case "new-project":
      return `New project: ${change.name}`;
    case "removed-project":
      return `Project removed: ${change.name}`;
    case "extra":
      return `${change.name}: a new extra appeared`;
  }
}

export const TOAST_LINES = 4;

/** At most four lines; the rest become one line "and N more". */
export function toastLines(changes: Change[]): string[] {
  const lines = changes.map(describeChange);
  if (lines.length <= TOAST_LINES) return lines;
  return [...lines.slice(0, TOAST_LINES), `and ${lines.length - TOAST_LINES} more`];
}
