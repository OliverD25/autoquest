import { z } from "zod";
import { defineAction } from "../action.js";
import { ActionFailure, RuleError } from "../result.js";
import { requireDate } from "../tasks.js";
import { addDays, localDate } from "../time.js";
import { loadTracked } from "../tracked.js";
import { planJudgeApply } from "../../judge/apply.js";
import { eventsOfDay, scoredDay } from "../../judge/day.js";
import { bountyRatingsSchema, unratedBounties, withBountyRatings } from "../../judge/bounties.js";
import { buildPacket } from "../../judge/packet.js";
import { buildPrompt, extractJsonObject, runJudgeProgram } from "../../judge/runner.js";
import { answerSchema, loadJudgements } from "../../judge/store.js";

export const judgeRun = defineAction({
  name: "judge.run",
  description: "Run the judge for one finished day with your own Claude Code (claude -p) and store its answer",
  input: z.object({
    day: z.string().optional().describe("the day, YYYY-MM-DD (default yesterday)"),
    model: z.string().min(1).default("sonnet").describe('the Claude model (default "sonnet")'),
    replace: z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean()).optional().describe("replace an answer already stored for this day"),
    timeoutSeconds: z.coerce.number().int().min(1).max(1800).default(300).describe("stop the judge after this many seconds (default 300)"),
  }),
  risk: "medium",
  changesData: true,
  slow: true,
  auditSummary: (result) => {
    const d = result.data as { day: string; bonus?: unknown; farming?: number; questNames?: number; unchanged?: boolean; ran: boolean };
    return { day: d.day, ran: d.ran, bonus: d.bonus, farming: d.farming, questNames: d.questNames, unchanged: d.unchanged };
  },
  async handler(input, ctx) {
    const today = localDate(ctx.now);
    const day = requireDate(input.day ?? addDays(today, -1));
    if (day >= today) throw new RuleError("day_not_over", `${day} is not over yet. Judge a day before ${today}.`);
    if ((await eventsOfDay(day)).length === 0) {
      return { changes: [], data: { day, ran: false, note: `No events on ${day}, so the judge was not started. Run a sync first if you expected some.` } };
    }
    const alreadyJudged = (await loadJudgements()).days[day] !== undefined;
    if (alreadyJudged && input.replace !== true) {
      throw new RuleError("already_judged", `${day} is already judged. Use replace to run the judge again.`);
    }
    const projects = (await loadTracked()).projects;
    const packet = buildPacket({
      day,
      scored: await scoredDay(day, ctx.now),
      projects,
      alreadyJudged,
      unratedBounties: await unratedBounties(projects),
    });
    const prompt = buildPrompt(packet);
    if (ctx.dryRun) {
      return {
        changes: [],
        data: { day, ran: false, promptLength: prompt.length, packet: { events: packet.events.length, notes: packet.notes.length, ruleXp: packet.ruleXp, maxBonus: packet.maxBonus, alreadyJudged } },
      };
    }

    const text = await runJudgeProgram({ prompt, model: input.model, timeoutSeconds: input.timeoutSeconds });
    const object = extractJsonObject(text);
    if (object === null) throw new ActionFailure("judge_no_json", "The judge program answered, but its output has no JSON object.");
    const parsed = answerSchema.safeParse({ ...object, day });
    if (!parsed.success) {
      const message = parsed.error.issues.map((i) => `${i.path.join(".") || "answer"}: ${i.message}`).join("; ");
      throw new ActionFailure("judge_answer_invalid", `The judge's answer is not valid: ${message}`);
    }
    // A bad bounty rating list is left out; it must not cost the day its judgement.
    const ratings = bountyRatingsSchema.safeParse(object.bountyRatings ?? []);
    const bountyRatings = ratings.success ? ratings.data : [];
    const apply = { ...parsed.data, replace: input.replace };
    const outcome = await withBountyRatings(await planJudgeApply(apply, ctx.now), bountyRatings, ctx.now);
    return {
      changes: outcome.changes,
      data: { ...(outcome.data as object), ran: true },
      // The saving runs under the data lock, so it plans again on the data as it is by then.
      commit: async () => {
        await (await withBountyRatings(await planJudgeApply(apply, ctx.now), bountyRatings, ctx.now)).commit?.();
      },
    };
  },
});
