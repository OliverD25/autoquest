import { z } from "zod";
import { defineAction } from "../action.js";
import { planSync, STATE_FILE } from "../sync.js";

export const syncRun = defineAction({
  name: "sync.run",
  description: "Read the tracked projects, score the new progress and write the game state file",
  input: z.object({}),
  risk: "low",
  changesData: true,
  isDefault: true,
  auditSummary: (result) => {
    const d = result.data as { newEvents: number; xpGained: number; stateChanged: boolean; skipped: unknown[] };
    return { newEvents: d.newEvents, xpGained: d.xpGained, stateChanged: d.stateChanged, skipped: d.skipped.length };
  },
  async handler(_input, ctx) {
    const plan = await planSync(ctx.now);
    const changes = plan.newEvents.map((e) => ({
      entity: "event",
      id: e.id,
      field: "logged",
      from: false,
      to: true,
    }));
    if (plan.stateChanged) {
      changes.push({ entity: "state", id: STATE_FILE, field: "content", from: plan.stateExisted, to: true });
    }
    return {
      changes,
      data: {
        newEvents: plan.newEvents.length,
        xpGained: plan.xpGained,
        stateChanged: plan.stateChanged,
        skipped: plan.skipped,
        notes: plan.notes,
      },
      commit: plan.apply,
    };
  },
});
