import { z } from "zod";
import { defineAction } from "../action.js";
import { readJson } from "../data-home.js";
import { RuleError } from "../result.js";
import { STATE_FILE } from "../sync.js";

export const stateShow = defineAction({
  name: "state.show",
  description: "Show the current game state (the content of state.json)",
  input: z.object({}),
  risk: "low",
  changesData: false,
  async handler() {
    const state = await readJson(STATE_FILE);
    if (state === null) throw new RuleError("no_state", "No game state yet. Run `autoquest sync` first.");
    return { changes: [], data: state };
  },
});
