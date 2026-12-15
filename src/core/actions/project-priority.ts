import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { MAX_PRIORITY_PROJECTS } from "../rules.js";
import { loadTracked, saveTracked } from "../tracked.js";

const bool = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());

export const projectPriority = defineAction({
  name: "project.priority",
  description: `Set or remove the "current priority" mark of a project (at most ${MAX_PRIORITY_PROJECTS}); its new events give 25% more XP while the mark is on`,
  input: z.object({
    id: z.string().min(1).describe("project id"),
    on: bool.describe("true sets the mark, false removes it"),
  }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const file = await loadTracked();
    const current = file.projects.find((p) => p.id === input.id);
    if (!current) throw new RuleError("unknown_project", `No tracked project with id "${input.id}".`);
    const was = current.priority === true;
    const marked = () => file.projects.filter((p) => p.priority === true);
    if (was === input.on) return { changes: [], data: { project: current, priorityProjects: marked().map((p) => p.id) } };
    if (input.on && marked().length >= MAX_PRIORITY_PROJECTS) {
      const names = marked().map((p) => `"${p.name}" (${p.id})`).join(", ");
      throw new RuleError("too_many_priorities", `At most ${MAX_PRIORITY_PROJECTS} projects can be a priority. Now marked: ${names}. Remove one first.`);
    }
    const next = { ...current };
    if (input.on) {
      next.priority = true;
      next.prioritySince = ctx.now.toISOString();
    } else {
      delete next.priority;
      delete next.prioritySince;
    }
    const projects = file.projects.map((p) => (p.id === current.id ? next : p));
    return {
      changes: [{ entity: "project", id: current.id, field: "priority", from: was, to: input.on }],
      data: { project: next, priorityProjects: projects.filter((p) => p.priority === true).map((p) => p.id) },
      commit: () => saveTracked({ ...file, projects }),
    };
  },
});
