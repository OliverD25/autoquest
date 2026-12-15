import type { GameEvent } from "./events.js";
import { DAILY_THREE_XP, DESK_CLEARED_XP, PRIORITY_BONUS, TOOL_USE_XP } from "./rules.js";
import { addDays, daysBetween, localDate } from "./time.js";

export const XP_TABLE = {
  commit: 5,
  merge: 40,
  stage_point_ticked: 120,
  stage_done: 400,
  queue_task_done: 60,
  owner_task_closed: 40,
  goal_point_met: 150,
  goal_plan_finished: 900,
  tool_use_proven: TOOL_USE_XP,
  pr_merged: 20,
  card_done: 30,
  desk_cleared: DESK_CLEARED_XP,
  daily_three: DAILY_THREE_XP,
} as const;

export const COMMITS_PER_DAY_CAP = 10;
export const TINY_COMMIT_LINES = 3;
export const TINY_COMMIT_XP = 1;
export const PROJECT_DAILY_XP_CAP = 300;
/** Cards are easy to move around, so only this many done cards per project and day are scored. */
export const CARDS_PER_DAY_CAP = 10;
/** Only activity is capped. A milestone (a stage point, a stage, a goal plan) is real progress and always pays in full. */
const CAPPED_KINDS: ReadonlySet<string> = new Set(["commit", "merge", "pr_merged"]);
export const ZONE_STREAK_DAYS = 3;
export const ZONE_BONUS = 0.1;
export const RUSTY_DAYS = 7;
export const MOMENTUM_DAYS = 14;

export type ScoredEvent = GameEvent & { day: string; xp: number; baseXp: number; bonus: number };

export type Stat = "build" | "plan" | "ship" | "tend";
export type Stats = Record<Stat, number>;

export type Effect = { id: string; label: string; detail: string };

export function taskXp(data: Record<string, unknown>): number {
  const minutes = typeof data.minutes === "number" ? data.minutes : null;
  const base = minutes === null ? 30 : Math.max(10, Math.min(120, Math.round(minutes * 1.5)));
  return base + (data.onTime === true ? 10 : 0);
}

/** A win on a code project with no link. It is shown everywhere and scores 0 XP unless the judge rewards it. */
export function isNote(event: GameEvent): boolean {
  return event.kind === "task_done" && event.data.isNote === true;
}

/** A note that earned nothing: it is no progress, so it does not count as an active day or end idleness. */
export function silentNote(event: GameEvent, rewards?: ReadonlyMap<string, number>): boolean {
  return isNote(event) && (rewards?.get(event.id) ?? 0) === 0;
}

function baseXpOf(event: GameEvent, fair: boolean, rewards?: ReadonlyMap<string, number>): number {
  if (isNote(event)) return rewards?.get(event.id) ?? 0;
  // A bounty carries its own XP since stage 9; an owner task closed before keeps the flat XP.
  if (event.kind === "owner_task_closed" && typeof event.data.reward === "number") return event.data.reward;
  if (event.kind === "task_done") return taskXp(event.data);
  if (fair && event.kind === "commit" && typeof event.data.changedLines === "number" && event.data.changedLines < TINY_COMMIT_LINES) {
    return TINY_COMMIT_XP;
  }
  return (XP_TABLE as Record<string, number>)[event.kind] ?? 0;
}

export function activeDays(events: GameEvent[]): Set<string> {
  return new Set(events.map((e) => localDate(new Date(e.at))));
}

/** The run of active days that ends on `day` (0 when `day` is not active). */
export function streakEndingOn(days: Set<string>, day: string): number {
  let n = 0;
  for (let d = day; days.has(d); d = addDays(d, -1)) n++;
  return n;
}

/** The run of active days ending today, or ending yesterday when today has no event yet. */
export function streakDays(days: Set<string>, asOfDay: string): number {
  return days.has(asOfDay) ? streakEndingOn(days, asOfDay) : streakEndingOn(days, addDays(asOfDay, -1));
}

export type ScoringOptions = {
  /** The first day the tiny-commit and daily-cap rules apply. Earlier days score as before. Unset: every day. */
  fairRulesFrom?: string;
  /** Ids of events the judge found to be farming: they score nothing. */
  farming?: ReadonlySet<string>;
  /** XP the judge gave to notes, by event id. */
  noteRewards?: ReadonlyMap<string, number>;
};

export function scoreEvents(events: GameEvent[], options: ScoringOptions = {}): ScoredEvent[] {
  const ordered = [...events].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  const days = activeDays(ordered.filter((e) => !silentNote(e, options.noteRewards)));
  const commitsSeen = new Map<string, number>();
  const cardsSeen = new Map<string, number>();
  const ruleXpSeen = new Map<string, number>();
  return ordered.map((event) => {
    const day = localDate(new Date(event.at));
    if (options.farming?.has(event.id)) return { ...event, day, baseXp: 0, bonus: 0, xp: 0 };
    const fair = options.fairRulesFrom === undefined || day >= options.fairRulesFrom;
    let baseXp = baseXpOf(event, fair, options.noteRewards);
    // Marked at the sync that found the event, so removing the mark later changes nothing logged. Before the caps, so the caps still hold.
    if (event.data.priorityBonus === true) baseXp = Math.round(baseXp * (1 + PRIORITY_BONUS));
    if (event.kind === "commit") {
      const key = `${event.projectId ?? ""}|${day}`;
      const n = (commitsSeen.get(key) ?? 0) + 1;
      commitsSeen.set(key, n);
      if (n > COMMITS_PER_DAY_CAP) baseXp = 0;
    }
    if (event.kind === "card_done") {
      const key = `${event.projectId ?? ""}|${day}`;
      const n = (cardsSeen.get(key) ?? 0) + 1;
      cardsSeen.set(key, n);
      if (n > CARDS_PER_DAY_CAP) baseXp = 0;
    }
    if (fair && event.projectId !== null && CAPPED_KINDS.has(event.kind)) {
      const key = `${event.projectId}|${day}`;
      const before = ruleXpSeen.get(key) ?? 0;
      ruleXpSeen.set(key, before + baseXp);
      const full = Math.max(0, Math.min(baseXp, PROJECT_DAILY_XP_CAP - before));
      baseXp = full + Math.floor((baseXp - full) / 2);
    }
    const bonus = streakEndingOn(days, day) >= ZONE_STREAK_DAYS ? Math.round(baseXp * ZONE_BONUS) : 0;
    return { ...event, day, baseXp, bonus, xp: baseXp + bonus };
  });
}

export function totalXp(scored: ScoredEvent[]): number {
  return scored.reduce((sum, e) => sum + e.xp, 0);
}

const levelStart = (level: number) => 50 * level * (level + 1);

export function levelInfo(xp: number): { level: number; xpIntoLevel: number; xpForNext: number } {
  let level = 0;
  while (levelStart(level + 1) <= xp) level++;
  return { level, xpIntoLevel: xp - levelStart(level), xpForNext: levelStart(level + 1) - levelStart(level) };
}

/** Stat points of an event for a code project. Events that scored no base XP (the commit cap) give none. */
export function statPoints(event: ScoredEvent): { stat: Stat; points: number } | null {
  if (event.baseXp === 0) return null;
  switch (event.kind) {
    case "commit":
      return { stat: event.data.planOnly === true ? "plan" : "build", points: 1 };
    case "merge":
      return { stat: "build", points: 3 };
    case "stage_point_ticked":
      return { stat: "ship", points: 5 };
    case "stage_done":
      return { stat: "ship", points: 15 };
    case "queue_task_done":
      return { stat: "ship", points: 2 };
    case "owner_task_closed":
      return { stat: "tend", points: 3 };
    case "desk_cleared":
      return { stat: "tend", points: 2 };
    case "goal_point_met":
      return { stat: "ship", points: 5 };
    case "goal_plan_finished":
      return { stat: "ship", points: 20 };
    case "tool_use_proven":
      return { stat: "ship", points: 3 };
    case "pr_merged":
    case "card_done":
      return { stat: "ship", points: 2 };
    case "task_done":
      return event.projectId === null ? null : { stat: "tend", points: 2 };
    default:
      return null;
  }
}

export function sumStats(events: ScoredEvent[]): Stats {
  const stats: Stats = { build: 0, plan: 0, ship: 0, tend: 0 };
  for (const e of events) {
    const p = statPoints(e);
    if (p) stats[p.stat] += p.points;
  }
  return stats;
}

/** 0 to 100: recent XP counts more, and fades to nothing over 14 days. */
export function momentum(events: ScoredEvent[], today: string): number {
  let sum = 0;
  for (const e of events) {
    const age = daysBetween(e.day, today);
    if (age >= 0 && age < MOMENTUM_DAYS) sum += (e.xp * (1 - age / MOMENTUM_DAYS)) / 6;
  }
  return Math.min(100, Math.round(sum));
}

/** Whole days since the last event, or null when there is none. */
export function idleDays(events: ScoredEvent[], today: string): number | null {
  let last: string | null = null;
  for (const e of events) if (last === null || e.day > last) last = e.day;
  return last === null ? null : Math.max(0, daysBetween(last, today));
}

export function projectEffects(args: {
  kind: "code" | "plain";
  idle: number | null;
  addedDay: string;
  today: string;
}): Effect[] {
  if (args.kind !== "code") return [];
  const since = args.idle ?? daysBetween(args.addedDay, args.today);
  if (since < RUSTY_DAYS) return [];
  const detail =
    args.idle === null
      ? `Added ${since} days ago and still no activity.`
      : `No activity for ${since} days.`;
  return [{ id: "rusty", label: "Rusty", detail }];
}

export function playerEffects(streak: number): Effect[] {
  if (streak < ZONE_STREAK_DAYS) return [];
  return [{ id: "in_the_zone", label: "In the Zone", detail: `${streak} active days in a row: +10% XP.` }];
}

/** The group of an event: its project's group, or data.group for a task with no project. */
export function groupOfEvent(event: GameEvent, groupOfProject: Map<string, string>): string | null {
  if (event.projectId !== null) return groupOfProject.get(event.projectId) ?? null;
  return typeof event.data.group === "string" ? event.data.group : null;
}
