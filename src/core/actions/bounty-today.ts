import { z } from "zod";
import { defineAction } from "../action.js";
import { loadBounties, saveBounties, SLOTS } from "../bounty-store.js";
import { ensureToday, swapPick } from "../bounty-today.js";
import { bountyBlock } from "../bounty-view.js";
import { localDate } from "../time.js";
import { loadTracked } from "../tracked.js";

export const bountyToday = defineAction({
  name: "bounty.today",
  description: "Today's three bounties: one quick, one high value, one old; fixed for the day, with one swap",
  input: z.object({ swap: z.enum(SLOTS).optional().describe("replace this pick (quick, value or old) with the next best; once per day") }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const today = localDate(ctx.now);
    const projects = (await loadTracked()).projects;
    const file = await loadBounties();
    const next = input.swap === undefined ? ensureToday(file, projects, today) : swapPick(file, projects, today, input.swap);
    const changed = next !== file;
    const view = bountyBlock(next, projects, today).today;
    return {
      changes: changed ? [{ entity: "bounties", id: today, field: input.swap === undefined ? "today" : `today.${input.swap}`, from: file.today?.date === today ? "picked" : null, to: "picked" }] : [],
      data: { today: view },
      ...(changed ? { commit: () => saveBounties(next) } : {}),
    };
  },
});
