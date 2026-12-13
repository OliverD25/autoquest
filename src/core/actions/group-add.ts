import { z } from "zod";
import { defineAction } from "../action.js";
import { loadGroups, saveGroups } from "../groups.js";
import { RuleError } from "../result.js";
import { slugify } from "../tracked.js";

export const groupAdd = defineAction({
  name: "group.add",
  description: "Add a group (an area of life)",
  input: z.object({ name: z.string().min(1).describe("group name") }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const id = slugify(input.name);
    if (!id) throw new RuleError("invalid_name", "The name must contain a letter or a digit.");
    const { file } = await loadGroups();
    if (file.groups.some((g) => g.id === id)) {
      throw new RuleError("duplicate_id", `A group with id "${id}" already exists.`);
    }
    const group = { id, name: input.name, addedAt: ctx.now.toISOString() };
    return {
      changes: [{ entity: "group", id, field: "exists", from: false, to: true }],
      data: { group },
      commit: () => saveGroups({ ...file, groups: [...file.groups, group] }),
    };
  },
});
