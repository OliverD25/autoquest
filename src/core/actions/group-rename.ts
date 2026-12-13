import { z } from "zod";
import { defineAction } from "../action.js";
import { loadGroups, requireGroup, saveGroups } from "../groups.js";

export const groupRename = defineAction({
  name: "group.rename",
  description: "Rename a group; its id stays",
  input: z.object({
    id: z.string().min(1).describe("group id"),
    name: z.string().min(1).describe("new group name"),
  }),
  risk: "low",
  changesData: true,
  async handler(input) {
    const { file } = await loadGroups();
    const group = requireGroup(file, input.id);
    const renamed = { ...group, name: input.name };
    return {
      changes:
        group.name === input.name
          ? []
          : [{ entity: "group", id: group.id, field: "name", from: group.name, to: input.name }],
      data: { group: renamed },
      commit: () => saveGroups({ ...file, groups: file.groups.map((g) => (g.id === group.id ? renamed : g)) }),
    };
  },
});
