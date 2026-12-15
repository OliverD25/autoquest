import type { GameState, Project } from "../types.js";
import { RUSTY_IDLE_DAYS } from "./things/tower-math.js";
import type { ThingInput } from "./things/contract.js";
import { hashSeed } from "./things/seed.js";
import { toolLinks, type ToolLink } from "../tools/model.js";
import { computeLayout, type WorldLayout } from "./layout.js";

export type ThingBase = Omit<ThingInput, "colour">;

export type ProjectModel = {
  id: string;
  name: string;
  group: string;
  grows: string;
  rusty: boolean;
  /** Marks on top of the thing: a beacon for a priority project, a flag for a clean desk. */
  priority: boolean;
  deskClear: boolean;
  base: ThingBase;
};

export type WorldModel = {
  layout: WorldLayout;
  projects: Map<string, ProjectModel>;
  /** Groups whose projects are all idle: drawn dim. */
  dimGroups: Set<string>;
  /** The lines of the shared tools: one per proven use. */
  links: ToolLink[];
};

export function thingBase(project: Project, state: GameState): ThingBase {
  const boss = state.bosses.find((b) => b.projectId === project.id);
  return {
    level: project.level,
    pointsMet: project.currentStages.reduce((sum, s) => sum + s.pointsMet, 0),
    pointsTotal: project.currentStages.reduce((sum, s) => sum + s.pointsTotal, 0),
    momentum: project.momentum,
    idleDays: project.idleDays ?? 0,
    rusty: project.effects.some((e) => e.id === "rusty"),
    boss: boss ? { pointsMet: boss.pointsMet, pointsTotal: boss.pointsTotal, tasksDone: boss.tasksDone, tasksTotal: boss.tasksTotal } : null,
    seed: hashSeed(project.id),
  };
}

export function buildModel(state: GameState): WorldModel {
  const layout = computeLayout(
    state.groups.map((g) => ({ id: g.id, name: g.name, level: g.level })),
    state.projects.map((p) => ({ id: p.id, group: p.group, level: p.level })),
  );
  const projects = new Map<string, ProjectModel>();
  for (const p of state.projects) {
    const base = thingBase(p, state);
    projects.set(p.id, { id: p.id, name: p.name, group: p.group, grows: p.grows, rusty: base.rusty || base.idleDays >= RUSTY_IDLE_DAYS, priority: p.priority === true, deskClear: p.deskClear === true, base });
  }
  const dimGroups = new Set<string>();
  for (const d of layout.districts) {
    const members = d.projectIds.map((id) => projects.get(id));
    if (members.length > 0 && members.every((m) => m?.rusty)) dimGroups.add(d.id);
  }
  return { layout, projects, dimGroups, links: toolLinks(state) };
}
