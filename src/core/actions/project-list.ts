import { z } from "zod";
import { defineAction } from "../action.js";
import { loadGroups, requireGroup } from "../groups.js";
import { loadTracked } from "../tracked.js";

export const projectList = defineAction({
  name: "project.list",
  description: "List the tracked projects",
  input: z.object({ group: z.string().min(1).optional().describe("only projects of this group id") }),
  risk: "low",
  changesData: false,
  async handler(input) {
    if (input.group !== undefined) requireGroup((await loadGroups()).file, input.group);
    const file = await loadTracked();
    const projects = input.group === undefined ? file.projects : file.projects.filter((p) => p.group === input.group);
    return { changes: [], data: { projects } };
  },
});
