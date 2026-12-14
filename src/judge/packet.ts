import type { GameEvent } from "../core/events.js";
import { scoreEvents, type ScoredEvent, type ScoringOptions } from "../core/scoring.js";
import type { TrackedProject } from "../core/tracked.js";
import { maxBonus } from "./store.js";

export const ANSWER_FORMAT = `Answer with one JSON object and nothing else:
{
  "day": "YYYY-MM-DD",              // the day of the packet
  "recap": "1 to 600 characters",   // what the day was, in plain words
  "questNames": [ { "eventId": "...", "name": "up to 80 characters" } ],  // a game name for an event
  "bonus": { "xp": 0, "reason": "..." },   // whole number from 0 up to maxBonus
  "farming": [ { "eventId": "...", "reason": "..." } ]   // only commit events that look like XP farming; they score 0
}
Every eventId must be an id from the packet's events.`;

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
}) {
  const byId = new Map(args.projects.map((p) => [p.id, p]));
  const ruleXp = ruleXpOf(args.scored);
  return {
    day: args.day,
    ruleXp,
    maxBonus: maxBonus(ruleXp),
    alreadyJudged: args.alreadyJudged,
    events: args.scored.map((e) => {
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
    answerFormat: ANSWER_FORMAT,
  };
}
