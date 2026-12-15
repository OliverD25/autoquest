import { z } from "zod";
import { defineAction } from "../action.js";
import { loadTools, requireTool, saveTools } from "../tool-store.js";

export const toolRemove = defineAction({
  name: "tool.remove",
  description: "Remove a shared tool. XP it already gave stays",
  input: z.object({ id: z.string().min(1).describe("tool id") }),
  risk: "medium",
  changesData: true,
  async handler(input) {
    const file = await loadTools();
    requireTool(file, input.id);
    return {
      changes: [{ entity: "tool", id: input.id, field: "exists", from: true, to: false }],
      commit: () => saveTools({ ...file, tools: file.tools.filter((t) => t.id !== input.id) }),
    };
  },
});
