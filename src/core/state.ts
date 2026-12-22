import { DEFAULT_FIGURE, type FigureId } from "./character.js";
import type { BountyFile } from "./bounty-store.js";
import { bountyBlock } from "./bounty-view.js";
import type { GameEvent } from "./events.js";
import { DEFAULT_GROUP_ID, type Group } from "./groups.js";
import {
  groupOfEvent,
  idleDays,
  levelInfo,
  momentum,
  playerEffects,
  projectEffects,
  scoreEvents,
  silentNote,
  streakDays,
  activeDays,
  sumStats,
  totalXp,
  type ScoredEvent,
} from "./scoring.js";
import type { GameState } from "./state-schema.js";
import type { Task } from "./tasks.js";
import { addDays, daysBetween, localDate } from "./time.js";
import type { TrackedProject } from "./tracked.js";
import type { ToolView } from "./tool-proof.js";
import { DEFAULT_GROWS } from "./world.js";
import { farmingIds, noteRewardMap, type JudgementsFile } from "../judge/store.js";
import type { GoalPlan } from "../readers/records/goal-plans.js";
import { isWaiting } from "../readers/records/my-tasks.js";
import type { RecordsSnapshot } from "../readers/records/snapshot.js";

export type StateInput = {
  projects: TrackedProject[];
  groups: Group[];
  events: GameEvent[];
  tasks: Task[];
  snapshots: Record<string, RecordsSnapshot | null>;
  fairRulesFrom?: string;
  judgements?: JudgementsFile;
  /** The figure the owner chose; unset or null: the default. */
  figure?: FigureId | null;
  /** The shared tools with their proof results; left out of the state when there are none. */
  tools?: ToolView[];
  /** The owner's tasks of the tracked projects as bounties; left out of the state when unset. */
  bounties?: BountyFile;
};

/** How many local days `xpByDay` covers: this week and the week before, which the trend compares. */
export const XP_DAYS = 14;
const WEEK = 7;

type StateProject = GameState["projects"][number];
type StateTask = GameState["tasks"]["now"][number];

const byDueThenNumber = (a: Task, b: Task) =>
  (a.due ?? "9999").localeCompare(b.due ?? "9999") || Number(a.id.slice(1)) - Number(b.id.slice(1));

function currentStages(snapshot: RecordsSnapshot | null) {
  const roadmap = snapshot?.roadmap;
  if (!roadmap) return [];
  return roadmap.currentStageIds.flatMap((id) => roadmap.stages.find((s) => s.id === id) ?? []);
}

type RoadmapStageRef = ReturnType<typeof currentStages>[number];

const stageView = (stage: RoadmapStageRef) => ({
  id: stage.id,
  name: stage.name,
  goal: stage.goal,
  pointsMet: stage.points.filter((pt) => pt.met).length,
  pointsTotal: stage.points.length,
});

function activePlan(snapshot: RecordsSnapshot | null): GoalPlan | null {
  return snapshot?.goalPlans?.find((g) => g.status === "active") ?? null;
}

function nextStep(
  snapshot: RecordsSnapshot | null,
  stage: RoadmapStageRef | null,
  ownTasks: Task[],
): StateProject["nextStep"] {
  const plan = activePlan(snapshot);
  const goalPoint = plan?.points.find((p) => !p.met);
  if (plan && goalPoint) return { text: goalPoint.text, reason: `goal plan ${plan.id}` };
  if (stage) {
    const index = stage.points.findIndex((p) => !p.met);
    const point = stage.points[index];
    if (point) return { text: point.text, reason: `stage point ${index + 1} of ${stage.points.length}` };
  }
  const queued = snapshot?.queue?.open.find((t) => t.state.toLowerCase().startsWith("ready"));
  if (queued) return { text: queued.name, reason: "top of the task queue" };
  const mine = snapshot?.myTasks?.open[0];
  if (mine) return { text: mine.title, reason: "waits on you" };
  const own = ownTasks.filter((t) => t.lane === "now").sort(byDueThenNumber)[0];
  if (own) return { text: own.title, reason: "your task" };
  return null;
}

/** Open tasks (not waiting) on the owner in the project's my-tasks file; a clear desk needs the file. */
function ownerTasksOf(snapshot: RecordsSnapshot | null): { ownerTasksOpen: number; deskClear: boolean } {
  const mine = snapshot?.myTasks;
  const open = mine ? mine.open.filter((t) => !isWaiting(t)).length : 0;
  return { ownerTasksOpen: open, deskClear: mine != null && open === 0 };
}

/** XP of the 7 days that end today, and of the 7 days before them. */
function weekXp(events: ScoredEvent[], today: string): { xp7d: number; xpPrev7d: number } {
  let xp7d = 0;
  let xpPrev7d = 0;
  for (const e of events) {
    const age = daysBetween(e.day, today);
    if (age >= 0 && age < WEEK) xp7d += e.xp;
    else if (age >= WEEK && age < 2 * WEEK) xpPrev7d += e.xp;
  }
  return { xp7d, xpPrev7d };
}

/** Player XP per local day, oldest first. It counts what `player.xp` counts: every event and the judge's bonus of the day. */
function xpByDay(scored: ScoredEvent[], judged: JudgementsFile, today: string): { date: string; xp: number }[] {
  const byDay = new Map<string, number>();
  for (const e of scored) byDay.set(e.day, (byDay.get(e.day) ?? 0) + e.xp);
  for (const [day, j] of Object.entries(judged.days)) byDay.set(day, (byDay.get(day) ?? 0) + j.bonus.xp);
  return Array.from({ length: XP_DAYS }, (_, i) => {
    const date = addDays(today, i - (XP_DAYS - 1));
    return { date, xp: byDay.get(date) ?? 0 };
  });
}

/** Priority projects first inside their group; each group keeps the places it had in the list. */
function priorityFirst(projects: StateProject[]): StateProject[] {
  const queues = new Map<string, StateProject[]>();
  for (const p of projects) queues.set(p.group, [...(queues.get(p.group) ?? []), p]);
  for (const [group, list] of queues) queues.set(group, [...list.filter((p) => p.priority === true), ...list.filter((p) => p.priority !== true)]);
  return projects.map((p) => queues.get(p.group)!.shift()!);
}

export function buildState(input: StateInput, now: Date): GameState {
  const today = localDate(now);
  const judged = input.judgements ?? { version: 1 as const, days: {} };
  const noteRewards = noteRewardMap(judged);
  const scored = scoreEvents(input.events, { fairRulesFrom: input.fairRulesFrom, farming: farmingIds(judged), noteRewards });
  // A note nobody rewarded is not progress: it is not an active day and it does not end idleness.
  const counted = scored.filter((e) => !silentNote(e, noteRewards));
  const days = activeDays(counted);
  const streak = streakDays(days, today);
  const judgedDays = Object.keys(judged.days).sort().reverse();
  // The judge's bonus is player XP of its day: no project, no group, no streak bonus.
  const total = totalXp(scored) + judgedDays.reduce((sum, d) => sum + (judged.days[d]?.bonus.xp ?? 0), 0);
  const questNames = new Map(Object.values(judged.days).flatMap((j) => j.questNames.map((q) => [q.eventId, q.name] as const)));
  const info = levelInfo(total);

  const groupOfProject = new Map(input.projects.map((p) => [p.id, p.group]));
  const scoredById = new Map(scored.map((e) => [e.id, e]));
  const sum = (events: ScoredEvent[]) => events.reduce((s, e) => s + e.xp, 0);

  const groupGrows = new Map(input.groups.map((g) => [g.id, g.grows ?? DEFAULT_GROWS]));
  const groups = input.groups.map((g) => {
    const events = counted.filter((e) => groupOfEvent(e, groupOfProject) === g.id);
    const xp = sum(events);
    return {
      id: g.id,
      name: g.name,
      grows: g.grows ?? DEFAULT_GROWS,
      level: levelInfo(xp).level,
      xp,
      momentum: momentum(events, today),
      idleDays: idleDays(events, today),
      projectCount: input.projects.filter((p) => p.group === g.id).length,
      openTasks: input.tasks.filter((t) => t.status === "open" && t.group === g.id).length,
    };
  });

  const projects: StateProject[] = input.projects.map((p) => {
    const events = counted.filter((e) => e.projectId === p.id);
    const xp = sum(events);
    const idle = idleDays(events, today);
    const snapshot = input.snapshots[p.id] ?? null;
    const stages = p.kind === "code" ? currentStages(snapshot) : [];
    const stage = stages[0] ?? null;
    const last = events.reduce<ScoredEvent | null>((a, e) => (a === null || e.at >= a.at ? e : a), null);
    const links: StateProject["links"] = {};
    for (const key of ["roadmapBoard", "notionDesk", "chat", "repo"] as const) {
      const value = p.links[key];
      if (value !== undefined) links[key] = value;
    }
    return {
      id: p.id,
      name: p.name,
      group: p.group,
      kind: p.kind,
      grows: p.grows ?? groupGrows.get(p.group) ?? DEFAULT_GROWS,
      growsFrom: p.grows ? "project" : "group",
      level: levelInfo(xp).level,
      xp,
      momentum: momentum(events, today),
      ...weekXp(events, today),
      idleDays: idle,
      effects: projectEffects({ kind: p.kind, idle, addedDay: localDate(new Date(p.addedAt)), today }),
      stats: p.kind === "code" ? sumStats(events) : null,
      currentStage: stage ? stageView(stage) : null,
      currentStages: stages.map(stageView),
      nextStep: nextStep(p.kind === "code" ? snapshot : null, stage, input.tasks.filter((t) => t.status === "open" && t.projectId === p.id)),
      links,
      lastEvent: last ? { title: last.title, at: last.at } : null,
      priority: p.priority === true,
      ...(p.priority === true && p.prioritySince ? { prioritySince: p.prioritySince } : {}),
      ...ownerTasksOf(p.kind === "code" ? snapshot : null),
    };
  });

  const codeIds = new Set(input.projects.filter((p) => p.kind === "code").map((p) => p.id));
  /** The proof marks, only for a win on a code project. */
  const proofOf = (projectId: string | null, proof: unknown, link: unknown, isNote: unknown) =>
    projectId !== null && codeIds.has(projectId) && (proof === "link" || proof === "word")
      ? { proof, ...(typeof link === "string" ? { link } : {}), ...(isNote === true ? { note: true } : {}) }
      : {};
  const toStateTask = (t: Task): StateTask => ({
    id: t.id,
    title: t.title,
    group: t.group,
    projectId: t.projectId ?? null,
    due: t.due ?? null,
    minutes: t.minutes ?? null,
    xp: scoredById.get(`task:${t.id}`)?.xp ?? null,
    ...proofOf(t.projectId ?? null, t.proof, t.link, t.isNote),
  });
  const open = input.tasks.filter((t) => t.status === "open").sort(byDueThenNumber);

  const log = [...scored]
    .filter((e) => e.xp > 0 || silentNote(e, noteRewards))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
    .slice(0, 20)
    .map((e) => ({
      at: e.at,
      projectId: e.projectId,
      title: e.title,
      xp: e.xp,
      ...(questNames.has(e.id) ? { questName: questNames.get(e.id) } : {}),
      ...proofOf(e.projectId, e.data.proof, e.data.link, e.data.isNote),
      ...(e.data.isNote === true && e.xp > 0 ? { rewarded: "judge" as const } : {}),
    }));
  const recaps = judgedDays.slice(0, 7).map((day) => ({ day, recap: judged.days[day]!.recap, bonus: judged.days[day]!.bonus.xp }));
  const newest = recaps[0];

  // Stat points are plain counts (a commit is 1, a merge 3), so the XP curve is applied to the total over all projects.
  const statTotals = projects.reduce(
    (t, p) => ({ build: t.build + (p.stats?.build ?? 0), ship: t.ship + (p.stats?.ship ?? 0), plan: t.plan + (p.stats?.plan ?? 0), tend: t.tend + (p.stats?.tend ?? 0) }),
    { build: 0, ship: 0, plan: 0, tend: 0 },
  );
  const codeGroups = new Set([DEFAULT_GROUP_ID, ...input.projects.filter((p) => p.kind === "code").map((p) => p.group)]);
  const character: NonNullable<GameState["character"]> = {
    figure: input.figure ?? DEFAULT_FIGURE,
    chosen: input.figure != null,
    level: info.level,
    lines: [
      ...(["build", "ship", "plan", "tend"] as const).map((id) => ({
        id,
        name: id[0]!.toUpperCase() + id.slice(1),
        source: "stat" as const,
        level: levelInfo(statTotals[id]).level,
      })),
      ...groups.filter((g) => !codeGroups.has(g.id)).map((g) => ({ id: g.id, name: g.name, source: "group" as const, level: g.level })),
    ],
  };

  const days14 = xpByDay(scored, judged, today);

  return {
    schemaVersion: 1,
    asOf: today,
    player: {
      level: info.level,
      xp: total,
      xpIntoLevel: info.xpIntoLevel,
      xpForNext: info.xpForNext,
      streakDays: streak,
      xpToday: days14[XP_DAYS - 1]!.xp,
      xp7d: days14.slice(-WEEK).reduce((s, d) => s + d.xp, 0),
      effects: playerEffects(streak),
    },
    xpByDay: days14,
    groups,
    projects: priorityFirst(projects),
    priorityProjects: projects.filter((p) => p.priority === true).map((p) => p.id),
    ...(input.bounties ? { bounties: bountyBlock(input.bounties, input.projects, today) } : {}),
    tasks: {
      now: open.filter((t) => t.lane === "now").map(toStateTask),
      next: open.filter((t) => t.lane === "next").map(toStateTask),
      doneToday: input.tasks
        .filter((t) => t.status === "done" && t.closedAt !== null && localDate(new Date(t.closedAt)) === today)
        .sort(byDueThenNumber)
        .map(toStateTask),
    },
    bosses: input.projects.flatMap((p): GameState["bosses"] => {
      const plan = p.kind === "code" ? activePlan(input.snapshots[p.id] ?? null) : null;
      if (!plan) return [];
      return [
        {
          projectId: p.id,
          planId: plan.id,
          name: plan.name,
          goal: plan.goal,
          pointsMet: plan.points.filter((pt) => pt.met).length,
          pointsTotal: plan.points.length,
          tasksDone: plan.tasksDone,
          tasksTotal: plan.tasksTotal,
        },
      ];
    }),
    character,
    ...(input.tools && input.tools.length > 0 ? { tools: input.tools } : {}),
    log,
    ...(newest ? { judge: { lastDay: newest.day, recap: newest.recap, bonus: newest.bonus }, recaps } : {}),
  };
}
