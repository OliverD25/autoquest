import { z } from "zod";
import { defineAction } from "../action.js";
import { buildMessage, findIdle, loadNudges, saveNudge } from "../nudge.js";
import { planSync } from "../sync.js";
import { loadTelegramConfig, notConfigured, sendTelegram } from "../telegram.js";
import { loadTracked } from "../tracked.js";

const bool = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());

export const nudgeRun = defineAction({
  name: "nudge.run",
  description: "Send one Telegram reminder about the most idle project with a quest for it (once per day)",
  input: z.object({
    days: z.coerce.number().int().min(1).max(60).default(3).describe("a project is idle after this many days (default 3)"),
    minutes: z.coerce.number().int().min(1).max(600).default(30).describe("size of the quest to suggest (default 30)"),
    force: bool.default(false).describe("send even when a reminder was already sent today"),
  }),
  risk: "medium",
  changesData: true,
  auditSummary: (result) => result.changes,
  async handler(input, ctx) {
    const { state } = await planSync(ctx.now);
    const idle = findIdle(state, (await loadTracked()).projects, input);
    const top = idle[0];
    if (top === undefined) return { changes: [], data: { outcome: "nothing_idle" } };
    const project = { id: top.id, name: top.name, idleDays: top.idleDays };
    const message = buildMessage(idle, input.minutes);
    const alsoIdle = idle.slice(1, 4).map(({ id, name, idleDays }) => ({ id, name, idleDays }));
    const base = { project, message, alsoIdle };
    if (ctx.dryRun) return { changes: [], data: { outcome: "dry_run", ...base } };

    const nudges = await loadNudges();
    const day = state.asOf;
    if (!input.force && nudges.sent.some((s) => s.day === day)) {
      return { changes: [], data: { outcome: "already_sent_today", project } };
    }
    const config = await loadTelegramConfig();
    if (config === null) throw notConfigured();
    return {
      changes: [{ entity: "nudge", id: day, field: "sent", from: null, to: top.id }],
      data: { outcome: "sent", ...base },
      async commit() {
        await sendTelegram(config, message);
        await saveNudge(nudges, { day, projectId: top.id, at: ctx.now.toISOString() });
      },
    };
  },
});
