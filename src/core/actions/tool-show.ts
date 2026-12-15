import { z } from "zod";
import { defineAction } from "../action.js";
import { loadTools, requireTool } from "../tool-store.js";

export const toolShow = defineAction({
  name: "tool.show",
  description: "Show one shared tool",
  input: z.object({ id: z.string().min(1).describe("tool id") }),
  risk: "low",
  changesData: false,
  async handler(input) {
    return { changes: [], data: { tool: requireTool(await loadTools(), input.id) } };
  },
});
