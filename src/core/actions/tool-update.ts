import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError, type Change } from "../result.js";
import { describeRule, ruleFields, ruleInputProblem, ruleOf } from "../tool-rule-input.js";
import { loadTools, requireTool, saveTools } from "../tool-store.js";
import { loadTracked } from "../tracked.js";

export const toolUpdate = defineAction({
  name: "tool.update",
  description: "Change the name, home project or proof rule of a shared tool",
  input: z
    .object({
      id: z.string().min(1).describe("tool id"),
      name: z.string().min(1).optional().describe("new tool name"),
      home: z.string().min(1).optional().describe("new home project id"),
      ...ruleFields,
    })
    .superRefine((v, ctx) => {
      const problem = ruleInputProblem(v, false);
      if (problem) ctx.addIssue({ code: "custom", path: ["rule"], message: problem });
    }),
  risk: "low",
  changesData: true,
  async handler(input) {
    const file = await loadTools();
    const current = requireTool(file, input.id);
    const next = { ...current };
    const changes: Change[] = [];
    const rule = ruleOf(input);
    if (input.name === undefined && input.home === undefined && rule === null) {
      throw new RuleError("nothing_to_update", "Give a name, a home or a rule.");
    }
    if (input.name !== undefined && input.name !== current.name) {
      changes.push({ entity: "tool", id: current.id, field: "name", from: current.name, to: input.name });
      next.name = input.name;
    }
    if (input.home !== undefined && input.home !== current.home) {
      if (!(await loadTracked()).projects.some((p) => p.id === input.home)) {
        throw new RuleError("unknown_project", `No tracked project with id "${input.home}".`);
      }
      if (current.uses.some((u) => u.project === input.home)) {
        throw new RuleError("home_cannot_use", `Project "${input.home}" uses this tool, so it cannot be its home. Remove that use first.`);
      }
      changes.push({ entity: "tool", id: current.id, field: "home", from: current.home, to: input.home });
      next.home = input.home;
    }
    if (rule !== null && describeRule(rule) !== describeRule(current.rule)) {
      changes.push({ entity: "tool", id: current.id, field: "rule", from: describeRule(current.rule), to: describeRule(rule) });
      next.rule = rule;
    }
    return { changes, data: { tool: next }, commit: () => saveTools({ ...file, tools: file.tools.map((t) => (t.id === current.id ? next : t)) }) };
  },
});
