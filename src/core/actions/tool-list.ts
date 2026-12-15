import { z } from "zod";
import { defineAction } from "../action.js";
import { loadTools } from "../tool-store.js";

export const toolList = defineAction({
  name: "tool.list",
  description: "List the shared tools with their home project, rule and uses",
  input: z.object({}),
  risk: "low",
  changesData: false,
  async handler() {
    return { changes: [], data: { tools: (await loadTools()).tools } };
  },
});
