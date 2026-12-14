import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { taskXp } from "../scoring.js";
import { loadTracked } from "../tracked.js";
import { loadTasks, resolvePlacement, saveTasks, type Task } from "../tasks.js";

/** One http or https address. Anything else is a usage error. */
export function requireWebLink(value: string): void {
  let ok: boolean;
  try {
    const url = new URL(value);
    ok = (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
  } catch {
    ok = false;
  }
  if (!ok) throw new RuleError("bad_link", `"${value}" is not one http or https address. Give a link such as https://example.com/pull/1.`);
}

export function describeWin(isNote: boolean, hasLink: boolean, kind: "code" | "plain" | undefined, xp: number): string {
  if (isNote) {
    return "Saved as a note with 0 XP: a code project earns XP from records, and this win has no link. To earn XP, log the win with --link <url> (a link to proof), or the judge may reward the note on its day.";
  }
  const base = `Saved. It gives about ${xp} XP on the next sync (more with an In the Zone bonus).`;
  return kind === "code" && hasLink ? `${base} It has a link as proof.` : base;
}

export const winLog = defineAction({
  name: "win.log",
  description:
    "Log something you already did as a finished own task. For a code project give a link to proof: without it the win is saved as a note with 0 XP (the judge may reward it). Life tasks and plain projects need no link.",
  input: z.object({
    title: z.string().min(1).describe("what you did"),
    project: z.string().min(1).optional().describe("id of a tracked project"),
    group: z.string().min(1).optional().describe('group id (default "life"; a project fixes it)'),
    minutes: z.coerce.number().int().positive().optional().describe("minutes it took"),
    note: z.string().min(1).optional().describe("a short note"),
    link: z.string().min(1).optional().describe("one http or https link to proof (a pull request, a page, a file); a code project earns XP only with it"),
  }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    if (input.link !== undefined) requireWebLink(input.link);
    const place = await resolvePlacement(input.group, input.project);
    const project = place.projectId === undefined ? undefined : (await loadTracked()).projects.find((p) => p.id === place.projectId);
    const proof = input.link === undefined ? "word" : "link";
    const isNote = project?.kind === "code" && input.link === undefined;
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
      proof,
      ...(input.link === undefined ? {} : { link: input.link }),
      ...(isNote ? { isNote: true } : {}),
      createdAt: at,
      closedAt: at,
    };
    return {
      changes: [
        { entity: "task", id: task.id, field: "exists", from: false, to: true },
        { entity: "task", id: task.id, field: "status", from: null, to: "done" },
      ],
      data: { task, xp: isNote ? 0 : taskXp({ minutes: input.minutes ?? null }), proof, ...(isNote ? { note: true } : {}), message: describeWin(isNote, input.link !== undefined, project?.kind, taskXp({ minutes: input.minutes ?? null })) },
      commit: () => saveTasks({ ...file, nextNumber: file.nextNumber + 1, tasks: [...file.tasks, task] }),
    };
  },
});
