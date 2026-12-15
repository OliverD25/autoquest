import { z } from "zod";
import { defineAction } from "../action.js";
import { loadBounties, saveBounties } from "../bounty-store.js";
import { planRating, ratingInput } from "../bounty-rate.js";

export const bountyRate = defineAction({
  name: "bounty.rate",
  description: "Rate one bounty: a value from 1 to 5 with a reason, minutes, what it unlocks and whether it is a key task",
  input: z.object(ratingInput),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const file = await loadBounties();
    const { next, change, bounty } = planRating(file, input, ctx.now);
    return {
      changes: change ? [change] : [],
      data: { bounty },
      ...(change ? { commit: () => saveBounties(next) } : {}),
    };
  },
});
