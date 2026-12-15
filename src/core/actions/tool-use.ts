import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { loadTools, requireTool, sameUse, saveTools, type ToolUse } from "../tool-store.js";
import { loadTracked } from "../tracked.js";

export const toolUse = defineAction({
  name: "tool.use",
  description: "Say that a project uses a shared tool (or, with --remove true, that it no longer does)",
  input: z
    .object({
      id: z.string().min(1).describe("tool id"),
      project: z.string().min(1).optional().describe("id of the tracked project that uses the tool"),
      name: z.string().min(1).optional().describe("free text for a project that is not tracked (never checked, never gives XP)"),
      remove: z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean()).optional().describe("remove this use instead of adding it"),
    })
    .refine((v) => (v.project === undefined) !== (v.name === undefined), { path: ["project"], message: "Give exactly one of --project and --name." }),
  risk: "low",
  changesData: true,
  async handler(input) {
    const file = await loadTools();
    const tool = requireTool(file, input.id);
    const label = input.project ?? input.name!;
    let use: ToolUse;
    if (input.project !== undefined) {
      if (!(await loadTracked()).projects.some((p) => p.id === input.project)) {
        throw new RuleError("unknown_project", `No tracked project with id "${input.project}". For a project that is not tracked use --name.`);
      }
      if (input.project === tool.home) throw new RuleError("home_cannot_use", `Project "${input.project}" is the home of this tool, so it cannot be a use of it.`);
      use = { project: input.project, tracked: true };
    } else use = { name: input.name!.trim(), tracked: false };

    const existing = tool.uses.find((u) => sameUse(u, use));
    let uses: ToolUse[];
    if (input.remove === true) {
      if (!existing) throw new RuleError("unknown_use", `"${label}" is not a use of tool "${tool.id}".`);
      uses = tool.uses.filter((u) => u !== existing);
    } else {
      if (existing) throw new RuleError("duplicate_use", `"${label}" already uses tool "${tool.id}".`);
      uses = [...tool.uses, use];
    }
    const adding = input.remove !== true;
    return {
      changes: [{ entity: "tool", id: tool.id, field: `uses.${label}`, from: !adding, to: adding }],
      data: { tool: { ...tool, uses } },
      commit: () => saveTools({ ...file, tools: file.tools.map((t) => (t.id === tool.id ? { ...tool, uses } : t)) }),
    };
  },
});
