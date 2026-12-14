import { z } from "zod";
import { defineAction } from "../action.js";
import { DEFAULT_FIGURE, FIGURES } from "../character.js";
import { loadFigureChoice } from "../character-store.js";
import { readJson } from "../data-home.js";
import { stateSchema } from "../state-schema.js";
import { STATE_FILE } from "../sync.js";

export const characterShow = defineAction({
  name: "character.show",
  description: "Show the owner's character: the figure, the level and the habit lines",
  input: z.object({}),
  risk: "low",
  changesData: false,
  async handler() {
    const choice = await loadFigureChoice();
    const raw = await readJson(STATE_FILE);
    const parsed = raw === null ? null : stateSchema.safeParse(raw);
    const state = parsed?.success ? parsed.data : null;
    const figure = choice ?? DEFAULT_FIGURE;
    return {
      changes: [],
      data: {
        figure: FIGURES.find((f) => f.id === figure),
        chosen: choice !== null,
        level: state?.player.level ?? 0,
        lines: state?.character?.lines ?? [],
        ...(state === null ? { note: "No game state yet. Run `autoquest sync` to see the level and the lines." } : {}),
      },
    };
  },
});
