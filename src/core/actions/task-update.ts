import { z } from "zod";
import { defineAction } from "../action.js";
import type { Change } from "../result.js";
import { RuleError } from "../result.js";
import { findTask, loadTasks, requireDate, resolvePlacement, saveTasks, type Task } from "../tasks.js";
import { taskInputs } from "./task-add.js";

export const taskUpdate = defineAction({
  name: "task.update",
  description: "Change an own task; only the given fields change",
  input: z.object({
    id: z.string().min(1).describe("task id, for example t3"),
    title: z.string().min(1).optional().describe("new title"),
    ...taskInputs,
  }),
  risk: "low",
  changesData: true,
  async handler(input) {
    const file = await loadTasks();
    const task = findTask(file, input.id);
    const given = [input.title, input.group, input.project, input.lane, input.due, input.minutes].some(
      (v) => v !== undefined,
    );
    if (!given) throw new RuleError("nothing_to_update", "Give at least one field to change.");

    const next: Task = { ...task };
    if (input.title !== undefined) next.title = input.title;
    if (input.lane !== undefined) next.lane = input.lane;
    if (input.minutes !== undefined) next.minutes = input.minutes;
    if (input.due !== undefined) next.due = requireDate(input.due);
    if (input.group !== undefined || input.project !== undefined) {
      const project = input.project ?? (input.group !== undefined ? task.projectId : undefined);
      const place = await resolvePlacement(input.group, project);
      next.group = place.group;
      if (place.projectId !== undefined) next.projectId = place.projectId;
    }

    const changes: Change[] = [];
    for (const field of ["title", "group", "projectId", "lane", "due", "minutes"] as const) {
      if (next[field] !== task[field]) {
        changes.push({ entity: "task", id: task.id, field, from: task[field] ?? null, to: next[field] ?? null });
      }
    }
    return {
      changes,
      data: { task: next },
      commit: () => saveTasks({ ...file, tasks: file.tasks.map((t) => (t.id === task.id ? next : t)) }),
    };
  },
});
