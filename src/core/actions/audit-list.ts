import { z } from "zod";
import { defineAction } from "../action.js";
import { loadAudit } from "../audit.js";

export const auditList = defineAction({
  name: "audit.list",
  description: "Show the newest audit lines (what the actions changed, and who ran them)",
  input: z.object({ limit: z.coerce.number().int().positive().default(20).describe("how many lines (default 20)") }),
  risk: "low",
  changesData: false,
  async handler(input) {
    const lines = (await loadAudit()).reverse().slice(0, input.limit);
    return { changes: [], data: { entries: lines } };
  },
});
