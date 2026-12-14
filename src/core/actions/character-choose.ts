import { z } from "zod";
import { defineAction } from "../action.js";
import { DEFAULT_FIGURE, figureId } from "../character.js";
import { loadFigureChoice, saveFigureChoice } from "../character-store.js";

export const characterChoose = defineAction({
  name: "character.choose",
  description: "Choose the figure of the owner's character (see character list). Changes nothing else",
  input: z.object({ figure: figureId.describe("figure id (see character list)") }),
  risk: "low",
  changesData: true,
  async handler(input) {
    const current = await loadFigureChoice();
    const same = current === input.figure;
    return {
      changes: same ? [] : [{ entity: "character", id: "owner", field: "figure", from: current ?? DEFAULT_FIGURE, to: input.figure }],
      data: { figure: input.figure, changed: !same, message: same ? "That figure is already chosen. Nothing changed." : undefined },
      commit: same ? undefined : () => saveFigureChoice(input.figure),
    };
  },
});
