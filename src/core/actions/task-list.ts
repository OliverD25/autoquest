import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { loadGroups, requireGroup } from "../groups.js";
import { loadTracked } from "../tracked.js";
import { loadTasks, type Task } from "../tasks.js";
import { localDate } from "../time.js";

const byDueThenNumber = (a: Task, b: Task) =>
  (a.due ?? "9999").localeCompare(b.due ?? "9999") || Number(a.id.slice(1)) - Number(b.id.slice(1));

export const taskList = defineAction({
  name: "task.list",
  description: "List own tasks by lane, plus what was done today",
  input: z.object({
    group: z.string().min(1).optional().describe("only this group id"),
    project: z.string().min(1).optional().describe("only this project id"),
    status: z.enum(["open", "done", "dropped"]).optional().describe('"open" (default), "done" or "dropped"'),
  }),
  risk: "low",
  changesData: false,
  async handler(input, ctx) {
    if (input.group !== undefined) requireGroup((await loadGroups()).file, input.group);
    if (input.project !== undefined && !(await loadTracked()).projects.some((p) => p.id === input.project)) {
      throw new RuleError("unknown_project", `No tracked project with id "${input.project}".`);
    }
    const all = (await loadTasks()).tasks.filter(
      (t) =>
        (input.group === undefined || t.group === input.group) &&
        (input.project === undefined || t.projectId === input.project),
    );
    const status = input.status ?? "open";
    const picked = all.filter((t) => t.status === status).sort(byDueThenNumber);
    const today = localDate(ctx.now);
    const doneToday = all
      .filter((t) => t.status === "done" && t.closedAt !== null && localDate(new Date(t.closedAt)) === today)
      .sort(byDueThenNumber);
    return {
      changes: [],
      data: {
        now: picked.filter((t) => t.lane === "now"),
        next: picked.filter((t) => t.lane === "next"),
        doneToday,
      },
    };
  },
});
