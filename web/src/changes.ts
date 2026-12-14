import type { GameState, Project } from "./types.js";

export type Change =
  | { kind: "xp"; projectId: string; name: string; amount: number }
  | { kind: "level"; projectId: string; name: string; level: number }
  | { kind: "point"; projectId: string; name: string; count: number }
  | { kind: "effect"; projectId: string; name: string; label: string; appeared: boolean }
  | { kind: "new-project"; projectId: string; name: string }
  | { kind: "removed-project"; projectId: string; name: string };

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
  return changes;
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
    case "new-project":
      return `New project: ${change.name}`;
    case "removed-project":
      return `Project removed: ${change.name}`;
  }
}

export const TOAST_LINES = 4;

/** At most four lines; the rest become one line "and N more". */
export function toastLines(changes: Change[]): string[] {
  const lines = changes.map(describeChange);
  if (lines.length <= TOAST_LINES) return lines;
  return [...lines.slice(0, TOAST_LINES), `and ${lines.length - TOAST_LINES} more`];
}
