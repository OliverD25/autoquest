import { z } from "zod";
import { defineAction } from "../action.js";
import { loadGroups, requireGroup } from "../groups.js";
import { pickQuests } from "../quests.js";
import { planSync } from "../sync.js";

export const questNext = defineAction({
  name: "quest.next",
  description: "Pick the best next quests for the time you have: own tasks, project next steps and boss steps",
  input: z.object({
    minutes: z.coerce.number().int().positive().default(45).describe("minutes you have (default 45)"),
    group: z.string().min(1).optional().describe("only quests of this group id"),
    limit: z.coerce.number().int().min(1).max(10).default(3).describe("how many quests (default 3, at most 10)"),
  }),
  risk: "low",
  changesData: false,
  async handler(input, ctx) {
    if (input.group !== undefined) requireGroup((await loadGroups()).file, input.group);
    const { state } = await planSync(ctx.now);
    const quests = pickQuests(state, input);
    const hint =
      quests.length > 0
        ? null
        : state.projects.length === 0 && state.tasks.now.length + state.tasks.next.length === 0
          ? "Nothing to pick yet. Track a project (project track) or add a task (task add)."
          : "No quest fits these limits. Try more minutes or another group.";
    return { changes: [], data: { quests, hint } };
  },
});
