import { z } from "zod";
import { defineAction } from "../action.js";
import { loadJudgements } from "../../judge/store.js";

export const judgeList = defineAction({
  name: "judge.list",
  description: "List the judged days with the recap, the bonus and the counts",
  input: z.object({}),
  risk: "low",
  changesData: false,
  async handler() {
    const file = await loadJudgements();
    const days = Object.keys(file.days)
      .sort()
      .reverse()
      .map((day) => {
        const j = file.days[day]!;
        return {
          day,
          recap: j.recap,
          bonus: j.bonus,
          questNames: j.questNames.length,
          farming: j.farming.length,
          noteRewards: j.noteRewards,
          appliedAt: j.appliedAt,
        };
      });
    return { changes: [], data: { days } };
  },
});
