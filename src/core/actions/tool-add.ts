import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { describeRule, ruleFields, ruleInputProblem, ruleOf } from "../tool-rule-input.js";
import { loadTools, saveTools, type Tool } from "../tool-store.js";
import { loadTracked, slugify } from "../tracked.js";

export const toolAdd = defineAction({
  name: "tool.add",
  description: "Register a shared tool: something built once in one tracked project (its home) and used by others",
  input: z
    .object({
      id: z.string().min(1).describe("tool id, a slug such as pocket-kit"),
      name: z.string().min(1).describe("tool name"),
      home: z.string().min(1).describe("id of the tracked project that built it"),
      ...ruleFields,
    })
    .superRefine((v, ctx) => {
      const problem = ruleInputProblem(v, true);
      if (problem) ctx.addIssue({ code: "custom", path: ["rule"], message: problem });
      if (slugify(v.id) !== v.id) ctx.addIssue({ code: "custom", path: ["id"], message: "The id must be a slug: lowercase letters, digits and dashes." });
    }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const file = await loadTools();
    if (file.tools.some((t) => t.id === input.id)) throw new RuleError("duplicate_id", `A tool with id "${input.id}" already exists.`);
    if (!(await loadTracked()).projects.some((p) => p.id === input.home)) {
      throw new RuleError("unknown_project", `No tracked project with id "${input.home}".`);
    }
    const rule = ruleOf(input)!;
    const tool: Tool = { id: input.id, name: input.name, home: input.home, rule, uses: [], createdAt: ctx.now.toISOString() };
    return {
      changes: [
        { entity: "tool", id: tool.id, field: "exists", from: false, to: true },
        { entity: "tool", id: tool.id, field: "rule", from: null, to: describeRule(rule) },
      ],
      data: { tool },
      commit: () => saveTools({ ...file, tools: [...file.tools, tool] }),
    };
  },
});
