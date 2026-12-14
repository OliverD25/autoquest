import type { GameState } from "./state-schema.js";
import { daysBetween } from "./time.js";

export type Quest = {
  title: string;
  source: "task" | "next_step" | "boss";
  projectId: string | null;
  projectName: string | null;
  group: string;
  minutes: number | null;
  why: string;
  links: GameState["projects"][number]["links"];
};

type Candidate = Quest & { tier: 0 | 1 | 2; idle: number; momentum: number; due: string; key: string };

const NEVER = 9999;

export function pickQuests(
  state: GameState,
  options: { minutes: number; group?: string; limit: number },
): Quest[] {
  const projects = new Map(state.projects.map((p) => [p.id, p]));
  const groupName = new Map(state.groups.map((g) => [g.id, g.name]));
  const groupMomentum = new Map(state.groups.map((g) => [g.id, g.momentum]));
  const raw: Omit<Candidate, "tier" | "why">[] = [];

  for (const t of [...state.tasks.now, ...state.tasks.next]) {
    if (t.minutes !== null && t.minutes > options.minutes) continue;
    const project = t.projectId === null ? undefined : projects.get(t.projectId);
    raw.push({
      title: t.title,
      source: "task",
      projectId: project?.id ?? null,
      projectName: project?.name ?? null,
      group: t.group,
      minutes: t.minutes,
      links: project?.links ?? {},
      idle: project?.idleDays ?? NEVER,
      momentum: project?.momentum ?? groupMomentum.get(t.group) ?? 0,
      due: t.due ?? "",
      key: `task:${t.id}`,
    });
  }

  const bossOf = new Map(state.bosses.map((b) => [b.projectId, b]));
  for (const p of state.projects) {
    const boss = bossOf.get(p.id);
    const base = {
      projectId: p.id,
      projectName: p.name,
      group: p.group,
      minutes: null,
      links: p.links,
      idle: p.idleDays ?? NEVER,
      momentum: p.momentum,
      due: "",
    };
    // A "your task" next step is the own task itself, already listed above.
    if (p.nextStep && p.nextStep.reason !== "your task") {
      const fromBoss = p.nextStep.reason.startsWith("goal plan");
      raw.push({ ...base, title: p.nextStep.text, source: fromBoss ? "boss" : "next_step", key: `step:${p.id}` });
    } else if (boss && boss.pointsMet === boss.pointsTotal && boss.tasksDone < boss.tasksTotal) {
      raw.push({
        ...base,
        title: `Finish the ${boss.tasksTotal - boss.tasksDone} open tasks of ${boss.name}`,
        source: "boss",
        key: `boss:${p.id}`,
      });
    }
  }

  const wanted = options.group === undefined ? raw : raw.filter((c) => c.group === options.group);
  const lowestGroup = [...new Set(wanted.map((c) => c.group))].sort(
    (a, b) => (groupMomentum.get(a) ?? 0) - (groupMomentum.get(b) ?? 0) || a.localeCompare(b),
  )[0];

  const candidates: Candidate[] = wanted.map((c) => {
    const project = c.projectId === null ? undefined : projects.get(c.projectId);
    const rusty = project?.effects.some((e) => e.id === "rusty") ?? false;
    if (c.source === "task" && c.due !== "" && c.due <= state.asOf) {
      const why = c.due === state.asOf ? "Due today" : `Overdue by ${daysBetween(c.due, state.asOf)} days`;
      return { ...c, tier: 0, why };
    }
    if (rusty) return { ...c, tier: 1, why: `Idle for ${c.idle} days` };
    if (c.group === lowestGroup) {
      return { ...c, tier: 1, why: `${groupName.get(c.group) ?? c.group} has the lowest momentum` };
    }
    return { ...c, tier: 2, why: c.idle === NEVER ? "Next on your list" : `Idle for ${c.idle} days` };
  });

  candidates.sort(
    (a, b) =>
      a.tier - b.tier ||
      (a.tier === 0 ? a.due.localeCompare(b.due) : 0) ||
      (a.tier === 1 ? b.idle - a.idle : 0) ||
      a.momentum - b.momentum ||
      a.key.localeCompare(b.key),
  );
  return candidates.slice(0, options.limit).map((c) => ({
    title: c.title,
    source: c.source,
    projectId: c.projectId,
    projectName: c.projectName,
    group: c.group,
    minutes: c.minutes,
    why: c.why,
    links: c.links,
  }));
}
