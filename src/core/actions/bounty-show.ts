import { z } from "zod";
import { defineAction } from "../action.js";
import { loadBounties, requireBounty } from "../bounty-store.js";
import { bountyView } from "../bounty-view.js";
import { localDate } from "../time.js";
import { loadTracked } from "../tracked.js";

export const bountyShow = defineAction({
  name: "bounty.show",
  description: "Show one bounty with its full steps and the project's jump links",
  input: z.object({
    project: z.string().min(1).describe("project id"),
    number: z.coerce.number().int().positive().describe("the task number in the project's my-tasks file"),
  }),
  risk: "low",
  changesData: false,
  async handler(input, ctx) {
    const bounty = requireBounty(await loadBounties(), input.project, input.number);
    const project = (await loadTracked()).projects.find((p) => p.id === input.project);
    return { changes: [], data: { bounty: bountyView(bounty, project, localDate(ctx.now)), links: project?.links ?? {} } };
  },
});
