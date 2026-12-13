import { z } from "zod";
import { defineAction } from "../action.js";
import { findTask, loadTasks, requireOpen, saveTasks } from "../tasks.js";

export const taskDrop = defineAction({
  name: "task.drop",
  description: "Drop an own task you will not do",
  input: z.object({ id: z.string().min(1).describe("task id, for example t3") }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const file = await loadTasks();
    const task = findTask(file, input.id);
    requireOpen(task);
    const closed = { ...task, status: "dropped" as const, closedAt: ctx.now.toISOString() };
    return {
      changes: [{ entity: "task", id: task.id, field: "status", from: "open", to: "dropped" }],
      data: { task: closed },
      commit: () => saveTasks({ ...file, tasks: file.tasks.map((t) => (t.id === task.id ? closed : t)) }),
    };
  },
});
