import { z } from "zod";
import { defineAction } from "../action.js";
import { DEFAULT_FIGURE, FIGURES } from "../character.js";

export const characterList = defineAction({
  name: "character.list",
  description: "List the figures the owner can choose for the character",
  input: z.object({}),
  risk: "low",
  changesData: false,
  async handler() {
    return { changes: [], data: { default: DEFAULT_FIGURE, figures: FIGURES } };
  },
});
