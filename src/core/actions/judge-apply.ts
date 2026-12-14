import { z } from "zod";
import { defineAction } from "../action.js";
import { planJudgeApply } from "../../judge/apply.js";
import { answerSchema } from "../../judge/store.js";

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
  description: "Store the judge's answer for one finished day: recap, quest names, a bonus, farming marks and rewards for notes",
  input: z.object({
    day: answerSchema.shape.day.describe("the judged day, YYYY-MM-DD"),
    recap: answerSchema.shape.recap.describe("what the day was, 1 to 600 characters"),
    questNames: json(answerSchema.shape.questNames).describe("a game name for events: a list of { eventId, name }"),
    bonus: json(answerSchema.shape.bonus).describe("{ xp, reason }; xp is at most 25% of the day's rule XP"),
    farming: json(answerSchema.shape.farming).describe("commit events that look like XP farming: a list of { eventId, reason }"),
    noteRewards: json(answerSchema.shape.noteRewards).optional().describe("XP for notes of the day (wins on code projects with no link): a list of { eventId, xp, reason }; bonus and rewards together stay within the day's limit"),
    replace: json(z.boolean()).optional().describe("replace an answer that is already stored for this day"),
  }),
  risk: "medium",
  changesData: true,
  auditSummary: (result) => {
    const d = result.data as { day: string; bonus: unknown; farming: number; questNames: number; noteRewards: number; unchanged: boolean };
    return { day: d.day, bonus: d.bonus, farming: d.farming, questNames: d.questNames, noteRewards: d.noteRewards, unchanged: d.unchanged };
  },
  handler: (input, ctx) => planJudgeApply({ ...input, noteRewards: input.noteRewards ?? [] }, ctx.now),
});
