import { z } from "zod";
import { defineAction } from "../action.js";
import { loadGroups } from "../groups.js";

export const groupList = defineAction({
  name: "group.list",
  description: "List the groups",
  input: z.object({}),
  risk: "low",
  changesData: false,
  async handler() {
    const { file } = await loadGroups();
    return { changes: [], data: { groups: file.groups } };
  },
});
