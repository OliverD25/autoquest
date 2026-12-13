import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { loadTracked, saveTracked } from "../tracked.js";

export const projectUntrack = defineAction({
  name: "project.untrack",
  description: "Remove a project from the tracked list",
  input: z.object({ id: z.string().min(1).describe("project id") }),
  risk: "medium",
  changesData: true,
  async handler(input) {
    const file = await loadTracked();
    if (!file.projects.some((p) => p.id === input.id)) {
      throw new RuleError("unknown_project", `No tracked project with id "${input.id}".`);
    }
    return {
      changes: [{ entity: "project", id: input.id, field: "tracked", from: true, to: false }],
      commit: () => saveTracked({ ...file, projects: file.projects.filter((p) => p.id !== input.id) }),
    };
  },
});
