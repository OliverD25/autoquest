import { z } from "zod";
import { defineAction } from "../action.js";
import { loadTasks, requireDate, resolvePlacement, saveTasks, type Task } from "../tasks.js";

export const taskInputs = {
  group: z.string().min(1).optional().describe('group id (default "life"; a project fixes it)'),
  project: z.string().min(1).optional().describe("id of a tracked project"),
  lane: z.enum(["now", "next"]).optional().describe('"now" or "next" (default "next")'),
  due: z.string().optional().describe("due date, YYYY-MM-DD"),
  minutes: z.coerce.number().int().positive().optional().describe("expected minutes"),
};

export const taskAdd = defineAction({
  name: "task.add",
  description: "Add an own task",
  input: z.object({
    title: z.string().min(1).describe("task title"),
    ...taskInputs,
    source: z.string().min(1).optional().describe('where it came from, for example "chat"'),
  }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const due = input.due === undefined ? undefined : requireDate(input.due);
    const place = await resolvePlacement(input.group, input.project);
    const file = await loadTasks();
    const task: Task = {
      id: `t${file.nextNumber}`,
      title: input.title,
      group: place.group,
      ...(place.projectId === undefined ? {} : { projectId: place.projectId }),
      lane: input.lane ?? "next",
      ...(due === undefined ? {} : { due }),
      ...(input.minutes === undefined ? {} : { minutes: input.minutes }),
      status: "open",
      ...(input.source === undefined ? {} : { source: input.source }),
      createdAt: ctx.now.toISOString(),
      closedAt: null,
    };
    return {
      changes: [{ entity: "task", id: task.id, field: "exists", from: false, to: true }],
      data: { task },
      commit: () => saveTasks({ ...file, nextNumber: file.nextNumber + 1, tasks: [...file.tasks, task] }),
    };
  },
});
