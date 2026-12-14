import { z } from "zod";
import { readJson, writeJsonAtomic } from "./data-home.js";
import type { GameEvent } from "./events.js";
import { loadGroups, requireGroup } from "./groups.js";
import { RuleError } from "./result.js";
import { localDate } from "./time.js";
import { loadTracked } from "./tracked.js";

const FILE = "tasks.json";
export const DEFAULT_TASK_GROUP = "life";

const taskSchema = z.object({
  id: z.string(),
  title: z.string(),
  group: z.string(),
  projectId: z.string().optional(),
  lane: z.enum(["now", "next"]),
  due: z.string().optional(),
  minutes: z.number().int().positive().optional(),
  status: z.enum(["open", "done", "dropped"]),
  source: z.string().optional(),
  note: z.string().optional(),
  /** How a win is backed. Only wins made after the rule existed carry it, so older wins keep their XP. */
  proof: z.enum(["link", "word"]).optional(),
  link: z.string().optional(),
  /** A win on a code project with no link: saved and shown, but it scores 0 XP unless the judge rewards it. */
  isNote: z.boolean().optional(),
  createdAt: z.string(),
  closedAt: z.string().nullable(),
});

const tasksSchema = z.object({
  version: z.literal(1),
  nextNumber: z.number().int().positive(),
  tasks: z.array(taskSchema),
});

export type Task = z.infer<typeof taskSchema>;
export type TasksFile = z.infer<typeof tasksSchema>;

export async function loadTasks(): Promise<TasksFile> {
  const raw = await readJson(FILE);
  if (raw === null) return { version: 1, nextNumber: 1, tasks: [] };
  return tasksSchema.parse(raw);
}

export async function saveTasks(file: TasksFile): Promise<void> {
  await writeJsonAtomic(FILE, file);
}

export function requireDate(value: string): string {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
  if (!valid) throw new RuleError("bad_date", `"${value}" is not a date in the form YYYY-MM-DD.`);
  return value;
}

/** Checks the group and project of a task. A project fixes the group. */
export async function resolvePlacement(
  group: string | undefined,
  projectId: string | undefined,
): Promise<{ group: string; projectId?: string }> {
  if (projectId !== undefined) {
    const project = (await loadTracked()).projects.find((p) => p.id === projectId);
    if (!project) throw new RuleError("unknown_project", `No tracked project with id "${projectId}".`);
    if (group !== undefined && group !== project.group) {
      throw new RuleError("group_conflict", `Project "${projectId}" is in group "${project.group}", not "${group}".`);
    }
    return { group: project.group, projectId };
  }
  const id = group ?? DEFAULT_TASK_GROUP;
  requireGroup((await loadGroups()).file, id);
  return { group: id };
}

export function findTask(file: TasksFile, id: string): Task {
  const task = file.tasks.find((t) => t.id === id);
  if (!task) throw new RuleError("unknown_task", `No task with id "${id}".`);
  return task;
}

export function requireOpen(task: Task): void {
  if (task.status !== "open") throw new RuleError("task_not_open", `Task "${task.id}" is ${task.status}, not open.`);
}

export async function taskEvents(sinceIso: string | null): Promise<GameEvent[]> {
  const since = sinceIso === null ? null : Date.parse(sinceIso);
  const events: GameEvent[] = [];
  for (const task of (await loadTasks()).tasks) {
    if (task.status !== "done" || task.closedAt === null) continue;
    if (since !== null && Date.parse(task.closedAt) < since) continue;
    const data: Record<string, unknown> = {
      group: task.group,
      minutes: task.minutes ?? null,
      due: task.due ?? null,
    };
    if (task.proof !== undefined) data.proof = task.proof;
    if (task.link !== undefined) data.link = task.link;
    if (task.isNote === true) data.isNote = true;
    if (task.note !== undefined) data.note = task.note;
    if (task.due !== undefined) data.onTime = localDate(new Date(task.closedAt)) <= task.due;
    events.push({
      id: `task:${task.id}`,
      projectId: task.projectId ?? null,
      kind: "task_done",
      at: task.closedAt,
      title: task.title,
      data,
    });
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}
