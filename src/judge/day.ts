import { loadEvents } from "../core/event-log.js";
import type { GameEvent } from "../core/events.js";
import { loadFairRulesFrom } from "../core/rules.js";
import type { ScoredEvent } from "../core/scoring.js";
import { localDate } from "../core/time.js";
import { scoreDay } from "./packet.js";
import { loadJudgements, noteRewardMap } from "./store.js";

/** The stored events of one local day. */
export async function eventsOfDay(day: string): Promise<GameEvent[]> {
  return (await loadEvents()).filter((e) => localDate(new Date(e.at)) === day);
}

/** The day's events scored by the rules, as if the given events were farming. */
export async function scoredDay(day: string, now: Date, farming: ReadonlySet<string> = new Set()): Promise<ScoredEvent[]> {
  const fairRulesFrom = await loadFairRulesFrom(now);
  return scoreDay(await loadEvents(), day, { fairRulesFrom, farming, noteRewards: noteRewardMap(await loadJudgements()) });
}
