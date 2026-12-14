import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { localDate } from "../time.js";
import { requireDate } from "../tasks.js";
import { eventsOfDay, scoredDay } from "../../judge/day.js";
import { ruleXpOf } from "../../judge/packet.js";
import { answerSchema, canonical, loadJudgements, maxBonus, saveJudgements } from "../../judge/store.js";

// The command line passes every flag as text, so structured fields may arrive as JSON text.
const json = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => {
    if (typeof v !== "string") return v;
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }, schema);

export const judgeApply = defineAction({
  name: "judge.apply",
  description: "Store the judge's answer for one finished day: recap, quest names, a bonus and farming marks",
  input: z.object({
    day: answerSchema.shape.day.describe("the judged day, YYYY-MM-DD"),
    recap: answerSchema.shape.recap.describe("what the day was, 1 to 600 characters"),
    questNames: json(answerSchema.shape.questNames).describe("a game name for events: a list of { eventId, name }"),
    bonus: json(answerSchema.shape.bonus).describe("{ xp, reason }; xp is at most 25% of the day's rule XP"),
    farming: json(answerSchema.shape.farming).describe("commit events that look like XP farming: a list of { eventId, reason }"),
    replace: json(z.boolean()).optional().describe("replace an answer that is already stored for this day"),
  }),
  risk: "medium",
  changesData: true,
  auditSummary: (result) => {
    const d = result.data as { day: string; bonus: unknown; farming: number; questNames: number; unchanged: boolean };
    return { day: d.day, bonus: d.bonus, farming: d.farming, questNames: d.questNames, unchanged: d.unchanged };
  },
  async handler(input, ctx) {
    const { day, replace, ...answer } = input;
    requireDate(day);
    const today = localDate(ctx.now);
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
    const scored = await scoredDay(day, ctx.now, new Set(answer.farming.map((f) => f.eventId)));
    const limit = maxBonus(ruleXpOf(scored));
    if (answer.bonus.xp > limit) {
      throw new RuleError("bonus_too_high", `The bonus ${answer.bonus.xp} is above the limit ${limit} (25% of the rule XP of ${day} after farming).`);
    }

    const file = await loadJudgements();
    const stored = file.days[day];
    const summary = {
      day,
      bonus: answer.bonus,
      farming: answer.farming.length,
      questNames: answer.questNames.length,
    };
    if (stored !== undefined && canonical(stored) === canonical(answer)) {
      return { changes: [], data: { ...summary, unchanged: true } };
    }
    if (stored !== undefined && replace !== true) {
      throw new RuleError("already_judged", `${day} is already judged with a different answer. Use replace to overwrite it.`);
    }
    const next = { ...file, days: { ...file.days, [day]: { ...answer, appliedAt: ctx.now.toISOString() } } };
    return {
      changes: [{ entity: "judgement", id: day, field: "answer", from: stored ? "judged" : null, to: "judged" }],
      data: { ...summary, unchanged: false },
      commit: () => saveJudgements(next),
    };
  },
});
