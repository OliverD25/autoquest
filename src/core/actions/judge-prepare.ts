import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { addDays, localDate } from "../time.js";
import { requireDate } from "../tasks.js";
import { loadTracked } from "../tracked.js";
import { scoredDay } from "../../judge/day.js";
import { unratedBounties } from "../../judge/bounties.js";
import { buildPacket } from "../../judge/packet.js";
import { loadJudgements } from "../../judge/store.js";

export const judgePrepare = defineAction({
  name: "judge.prepare",
  description: "Build the packet the judge reads for one day: the day's events, rule XP, the bonus limit, the bounties still to rate and the answer format",
  input: z.object({ day: z.string().optional().describe("the day, YYYY-MM-DD (default yesterday)") }),
  risk: "low",
  changesData: false,
  async handler(input, ctx) {
    const today = localDate(ctx.now);
    const day = requireDate(input.day ?? addDays(today, -1));
    if (day >= today) throw new RuleError("day_not_over", `${day} is not over yet. Judge a day before ${today}.`);
    const scored = await scoredDay(day, ctx.now);
    const projects = (await loadTracked()).projects;
    const packet = buildPacket({
      day,
      scored,
      projects,
      alreadyJudged: (await loadJudgements()).days[day] !== undefined,
      unratedBounties: await unratedBounties(projects),
    });
    return { changes: [], data: packet };
  },
});
