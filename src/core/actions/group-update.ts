import { z } from "zod";
import { defineAction } from "../action.js";
import { loadGroups, requireGroup, saveGroups } from "../groups.js";
import { growsId } from "../world.js";

export const groupUpdate = defineAction({
  name: "group.update",
  description: "Choose what a group grows on the screen",
  input: z.object({
    id: z.string().min(1).describe("group id"),
    grows: growsId.describe("what the group grows (see world list)"),
  }),
  risk: "low",
  changesData: true,
  async handler(input) {
    const { file } = await loadGroups();
    const group = requireGroup(file, input.id);
    const updated = { ...group, grows: input.grows };
    return {
      changes:
        group.grows === input.grows
          ? []
          : [{ entity: "group", id: group.id, field: "grows", from: group.grows ?? null, to: input.grows }],
      data: { group: updated },
      commit: () => saveGroups({ ...file, groups: file.groups.map((g) => (g.id === group.id ? updated : g)) }),
    };
  },
});
