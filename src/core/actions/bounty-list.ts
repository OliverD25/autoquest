import { z } from "zod";
import { defineAction } from "../action.js";
import { loadBounties } from "../bounty-store.js";
import { bountyViews, isOpen } from "../bounty-view.js";
import { localDate } from "../time.js";
import { loadTracked } from "../tracked.js";

export const bountyList = defineAction({
  name: "bounty.list",
  description: "List the owner's tasks of the tracked projects as bounties, the best reward first",
  input: z.object({
    project: z.string().min(1).optional().describe("only bounties of this project id"),
    state: z.enum(["open", "waiting", "claimed", "all"]).default("open").describe("open (default), waiting, claimed or all"),
    maxMinutes: z.coerce.number().int().positive().optional().describe("only bounties that take at most this many minutes"),
  }),
  risk: "low",
  changesData: false,
  async handler(input, ctx) {
    const views = bountyViews(await loadBounties(), (await loadTracked()).projects, localDate(ctx.now));
    const bounties = views.filter(
      (v) =>
        (input.project === undefined || v.projectId === input.project) &&
        (input.maxMinutes === undefined || v.minutes <= input.maxMinutes) &&
        (input.state === "all" ||
          (input.state === "open" && isOpen(v)) ||
          (input.state === "waiting" && v.status === "open" && v.waiting) ||
          (input.state === "claimed" && v.status === "claimed")),
    );
    return { changes: [], data: { bounties } };
  },
});
