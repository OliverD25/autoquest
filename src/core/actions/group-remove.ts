import { z } from "zod";
import { defineAction } from "../action.js";
import { loadGroups, requireGroup, saveGroups } from "../groups.js";
import { RuleError } from "../result.js";
import { loadTracked } from "../tracked.js";

export const groupRemove = defineAction({
  name: "group.remove",
  description: "Remove a group that has no projects",
  input: z.object({ id: z.string().min(1).describe("group id") }),
  risk: "medium",
  changesData: true,
  async handler(input) {
    const { file } = await loadGroups();
    requireGroup(file, input.id);
    const tracked = await loadTracked();
    const members = tracked.projects.filter((p) => p.group === input.id);
    if (members.length > 0) {
      throw new RuleError(
        "group_not_empty",
        `Group "${input.id}" still has ${members.length} project(s): ${members.map((p) => p.id).join(", ")}.`,
      );
    }
    return {
      changes: [{ entity: "group", id: input.id, field: "exists", from: true, to: false }],
      commit: () => saveGroups({ ...file, groups: file.groups.filter((g) => g.id !== input.id) }),
    };
  },
});
