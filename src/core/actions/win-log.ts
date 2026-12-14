import { z } from "zod";
import { defineAction } from "../action.js";
import { loadTasks, resolvePlacement, saveTasks, type Task } from "../tasks.js";

export const winLog = defineAction({
  name: "win.log",
  description: "Log something you already did as a finished own task, so the next sync gives its XP",
  input: z.object({
    title: z.string().min(1).describe("what you did"),
    project: z.string().min(1).optional().describe("id of a tracked project"),
    group: z.string().min(1).optional().describe('group id (default "life"; a project fixes it)'),
    minutes: z.coerce.number().int().positive().optional().describe("minutes it took"),
    note: z.string().min(1).optional().describe("a short note"),
  }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const place = await resolvePlacement(input.group, input.project);
    const file = await loadTasks();
    const at = ctx.now.toISOString();
    const task: Task = {
      id: `t${file.nextNumber}`,
      title: input.title,
      group: place.group,
      ...(place.projectId === undefined ? {} : { projectId: place.projectId }),
      lane: "now",
      ...(input.minutes === undefined ? {} : { minutes: input.minutes }),
      status: "done",
      source: "win",
      ...(input.note === undefined ? {} : { note: input.note }),
      createdAt: at,
      closedAt: at,
    };
    return {
      changes: [
        { entity: "task", id: task.id, field: "exists", from: false, to: true },
        { entity: "task", id: task.id, field: "status", from: null, to: "done" },
      ],
      data: { task },
      commit: () => saveTasks({ ...file, nextNumber: file.nextNumber + 1, tasks: [...file.tasks, task] }),
    };
  },
});
