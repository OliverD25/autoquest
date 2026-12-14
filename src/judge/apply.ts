import type { Outcome } from "../core/action.js";
import { RuleError } from "../core/result.js";
import { requireDate } from "../core/tasks.js";
import { localDate } from "../core/time.js";
import { eventsOfDay, scoredDay } from "./day.js";
import { isNote, taskXp } from "../core/scoring.js";
import { ruleXpOf } from "./packet.js";
import { canonical, loadJudgements, maxBonus, saveJudgements, type JudgeAnswer } from "./store.js";

/** The one place that checks and stores a judge's answer. Both judge.apply and judge.run use it. */
export async function planJudgeApply(input: JudgeAnswer & { replace?: boolean }, now: Date): Promise<Outcome> {
  const { day, replace, ...answer } = input;
  requireDate(day);
  const today = localDate(now);
  if (day >= today) throw new RuleError("day_not_over", `${day} is not over yet. Judge a day before ${today}.`);

  const events = await eventsOfDay(day);
  const kindOf = new Map(events.map((e) => [e.id, e.kind]));
  for (const { eventId } of [...answer.questNames, ...answer.farming]) {
    if (!kindOf.has(eventId)) throw new RuleError("unknown_event", `"${eventId}" is not an event of ${day}.`);
  }
  for (const { eventId } of answer.farming) {
    if (kindOf.get(eventId) !== "commit") {
      throw new RuleError("farming_not_commit", `"${eventId}" is a ${kindOf.get(eventId)} event. Only commits can be farming.`);
    }
  }
  const scored = await scoredDay(day, now, new Set(answer.farming.map((f) => f.eventId)));
  const limit = maxBonus(ruleXpOf(scored));
  if (answer.bonus.xp > limit) {
    throw new RuleError("bonus_too_high", `The bonus ${answer.bonus.xp} is above the limit ${limit} (25% of the rule XP of ${day} after farming).`);
  }
  const notes = new Map(events.filter(isNote).map((e) => [e.id, e]));
  const rewarded = new Set<string>();
  for (const reward of answer.noteRewards) {
    const note = notes.get(reward.eventId);
    if (!note) throw new RuleError("not_a_note", `"${reward.eventId}" is not a note of ${day}. Only a win on a code project with no link can be rewarded.`);
    if (rewarded.has(reward.eventId)) throw new RuleError("duplicate_reward", `"${reward.eventId}" is rewarded twice.`);
    rewarded.add(reward.eventId);
    const most = taskXp(note.data);
    if (reward.xp > most) throw new RuleError("note_reward_too_high", `The reward ${reward.xp} for "${reward.eventId}" is above ${most}, what a normal win would give.`);
  }
  const given = answer.bonus.xp + answer.noteRewards.reduce((sum, r) => sum + r.xp, 0);
  if (given > limit) {
    throw new RuleError("bonus_and_rewards_too_high", `The bonus and the note rewards together (${given}) are above the limit ${limit} (25% of the rule XP of ${day} after farming).`);
  }

  const file = await loadJudgements();
  const stored = file.days[day];
  const summary = {
    day,
    bonus: answer.bonus,
    farming: answer.farming.length,
    questNames: answer.questNames.length,
    noteRewards: answer.noteRewards.length,
  };
  if (stored !== undefined && canonical(stored) === canonical(answer)) {
    return { changes: [], data: { ...summary, unchanged: true } };
  }
  if (stored !== undefined && replace !== true) {
    throw new RuleError("already_judged", `${day} is already judged with a different answer. Use replace to overwrite it.`);
  }
  const next = { ...file, days: { ...file.days, [day]: { ...answer, appliedAt: now.toISOString() } } };
  return {
    changes: [{ entity: "judgement", id: day, field: "answer", from: stored ? "judged" : null, to: "judged" }],
    data: { ...summary, unchanged: false },
    commit: () => saveJudgements(next),
  };
}
