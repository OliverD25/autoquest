import type { GameEvent } from "../core/events.js";
import { isNote, scoreEvents, taskXp, type ScoredEvent, type ScoringOptions } from "../core/scoring.js";
import type { TrackedProject } from "../core/tracked.js";
import { maxBonus } from "./store.js";

export const ANSWER_FORMAT = `Answer with one JSON object and nothing else:
{
  "day": "YYYY-MM-DD",              // the day of the packet
  "recap": "1 to 600 characters",   // what the day was, in plain words
  "questNames": [ { "eventId": "...", "name": "up to 80 characters" } ],  // a game name for an event
  "bonus": { "xp": 0, "reason": "..." },   // whole number from 0 up to maxBonus
  "farming": [ { "eventId": "...", "reason": "..." } ],   // only commit events that look like XP farming; they score 0
  "noteRewards": [ { "eventId": "...", "xp": 0, "reason": "..." } ],   // XP for notes; each id is from the packet's notes
  "bountyRatings": [ { "project": "...", "number": 0, "value": 3, "minutes": 10, "reason": "...", "unlocks": "...", "key": false } ]   // optional; only tasks from unratedBounties
}
Every eventId must be an id from the packet's events, except noteRewards: those ids are from the packet's notes.
A note reward is a whole number from 0 up to the note's maxXp, and the bonus and all note rewards together stay within maxBonus.
A bounty rating is a value from 1 (small) to 5 (very high) with a short reason; rate only tasks listed in unratedBounties, never invent one.`;

export function scoreDay(events: GameEvent[], day: string, options: ScoringOptions): ScoredEvent[] {
  return scoreEvents(events, options).filter((e) => e.day === day);
}

/** The XP the rules gave the day, without own tasks and without any bonus. */
export function ruleXpOf(dayEvents: ScoredEvent[]): number {
  return dayEvents.filter((e) => e.kind !== "task_done").reduce((sum, e) => sum + e.baseXp, 0);
}

export function buildPacket(args: {
  day: string;
  scored: ScoredEvent[];
  projects: TrackedProject[];
  alreadyJudged: boolean;
  /** Owner tasks that only the rule has rated yet. */
  unratedBounties?: unknown[];
}) {
  const byId = new Map(args.projects.map((p) => [p.id, p]));
  const ruleXp = ruleXpOf(args.scored);
  return {
    day: args.day,
    ruleXp,
    maxBonus: maxBonus(ruleXp),
    alreadyJudged: args.alreadyJudged,
    notes: args.scored.filter(isNote).map((e) => {
      const project = e.projectId === null ? undefined : byId.get(e.projectId);
      return {
        id: e.id,
        project: project?.name ?? null,
        title: e.title,
        note: typeof e.data.note === "string" ? e.data.note : null,
        minutes: typeof e.data.minutes === "number" ? e.data.minutes : null,
        maxXp: taskXp(e.data),
      };
    }),
    events: args.scored.filter((e) => !isNote(e)).map((e) => {
      const project = e.projectId === null ? undefined : byId.get(e.projectId);
      const group = project?.group ?? (typeof e.data.group === "string" ? e.data.group : null);
      return {
        id: e.id,
        kind: e.kind,
        project: project?.name ?? null,
        group,
        summary: e.title,
        baseXp: e.baseXp,
        ...(typeof e.data.changedLines === "number" ? { changedLines: e.data.changedLines } : {}),
      };
    }),
    unratedBounties: args.unratedBounties ?? [],
    answerFormat: ANSWER_FORMAT,
  };
}
