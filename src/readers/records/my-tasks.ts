import { readTrackedFile } from "../../core/path-guard.js";
import { keyValue, lines } from "./markdown.js";

/** The fields after `kind` are read since stage 9: snapshots saved before have none of them. */
export type OwnerTask = {
  number: number;
  title: string;
  state: string;
  kind: string;
  added?: string;
  why?: string;
  /** The text of a "Wait:" line, or of a state that starts with "Wait". */
  wait?: string;
  waiting?: boolean;
  steps?: string;
  doneWhen?: string;
};

/**
 * `done` holds the numbers of finished tasks from docs/my-tasks-done.md and from a "## Done" part of my-tasks.md.
 * It is missing when the project keeps neither. Then a task that leaves the open list counts as finished, as before.
 */
export type MyTasks = { open: OwnerTask[]; done?: number[] };

const ADDED = /Added:\**\s*(\d{4}-\d{2}-\d{2})/i;
const STEPS = /^\*\*Steps:?\*\*:?\s*$/i;
const DONE_WHEN = /^\*\*Done when:?\*\*:?\s*(.*)$/i;

/** Works for snapshots saved before `waiting` existed too. */
export function isWaiting(task: Pick<OwnerTask, "state" | "wait" | "waiting">): boolean {
  return task.waiting ?? (task.wait !== undefined || /^wait/i.test(task.state.trim()));
}

/** Numbers of tasks in a done list: "### 12. Title" headings and "- 12. Title" list lines. Plain "1." lines are steps, not tasks. */
export function doneNumbers(text: string): number[] {
  const found = new Set<number>();
  for (const line of lines(text)) {
    const m = /^#{2,4}\s+(\d+)[.)]/.exec(line) ?? /^\s*[-*]\s+(?:\[[xX ]\]\s+)?(?:~~|\*\*)?(\d+)[.)]/.exec(line);
    if (m) found.add(Number(m[1]));
  }
  return [...found].sort((a, b) => a - b);
}

function parseTask(number: number, title: string, body: string[]): OwnerTask {
  const task: OwnerTask = { number, title, state: "", kind: "" };
  let mode: "fields" | "steps" | "doneWhen" = "fields";
  const steps: string[] = [];
  const doneWhen: string[] = [];
  for (const line of body) {
    const doneLine = DONE_WHEN.exec(line.trim());
    if (doneLine) {
      mode = "doneWhen";
      doneWhen.push(doneLine[1] ?? "");
      continue;
    }
    if (mode === "doneWhen") {
      if (line.trim() === "") mode = "fields";
      else doneWhen.push(line.trim());
      continue;
    }
    if (STEPS.test(line.trim())) {
      mode = "steps";
      continue;
    }
    if (mode === "steps") {
      steps.push(line.trimEnd());
      continue;
    }
    const kv = keyValue(line);
    if (!kv) continue;
    if (kv.key === "state") task.state = kv.value;
    if (kv.key === "kind") {
      task.kind = kv.value.split("·")[0]?.trim() ?? "";
      const added = ADDED.exec(kv.value);
      if (added) task.added = added[1];
    }
    if (kv.key === "added" && /^\d{4}-\d{2}-\d{2}/.test(kv.value)) task.added = kv.value.slice(0, 10);
    if (kv.key === "why") task.why = kv.value;
    if (kv.key === "wait") task.wait = kv.value;
  }
  const stepsText = steps.join("\n").trim();
  if (stepsText !== "") task.steps = stepsText;
  const doneText = doneWhen.join(" ").trim();
  if (doneText !== "") task.doneWhen = doneText;
  if (task.wait === undefined && /^wait/i.test(task.state.trim())) task.wait = task.state.replace(/^wait\w*\s*:?\s*/i, "").trim() || task.state;
  task.waiting = task.wait !== undefined;
  return task;
}

export function parseMyTasks(text: string): MyTasks {
  const blocks: Array<{ number: number; title: string; body: string[] }> = [];
  let doneLines: string[] | null = null;
  let section: "open" | "done" | "other" = "other";
  let current: (typeof blocks)[number] | null = null;

  for (const line of lines(text)) {
    if (line.startsWith("## ")) {
      current = null;
      section = /^## Open\b/i.test(line) ? "open" : /^## Done\b/i.test(line) ? "done" : "other";
      if (section === "done") doneLines ??= [];
      continue;
    }
    if (section === "done") {
      doneLines?.push(line);
      continue;
    }
    if (section !== "open") continue;
    const heading = /^### (\d+)\.\s*(.*)$/.exec(line);
    if (heading) {
      current = { number: Number(heading[1]), title: (heading[2] ?? "").trim(), body: [] };
      blocks.push(current);
      continue;
    }
    current?.body.push(line);
  }
  const result: MyTasks = { open: blocks.map((b) => parseTask(b.number, b.title, b.body)) };
  if (doneLines !== null) result.done = doneNumbers((doneLines as string[]).join("\n"));
  return result;
}

/** Reads docs/my-tasks.md, and docs/my-tasks-done.md when it exists. Missing files are normal. */
export async function readMyTasks(projectId: string): Promise<MyTasks | null> {
  const text = await readTrackedFile(projectId, "docs/my-tasks.md");
  if (text === null) return null;
  const parsed = parseMyTasks(text);
  const doneText = await readTrackedFile(projectId, "docs/my-tasks-done.md");
  if (doneText !== null) parsed.done = [...new Set([...(parsed.done ?? []), ...doneNumbers(doneText)])].sort((a, b) => a - b);
  return parsed;
}
