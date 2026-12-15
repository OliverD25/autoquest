import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { BountyFile } from "../src/core/bounty-store.js";
import type { GameEvent } from "../src/core/events.js";
import { act, commit, git, makeFolder, type Sandbox } from "./helpers.js";

export type TaskSpec = { number: number; title?: string; kind?: string; state?: string; added?: string; why?: string };

export const taskText = (t: TaskSpec) =>
  [
    `### ${t.number}. ${t.title ?? `Made-up task ${t.number}`}`,
    "",
    `- **State:** ${t.state ?? "Ready"}`,
    `- **Kind:** ${t.kind ?? "click"}${t.added ? ` · **Added:** ${t.added}` : ""}`,
    ...(t.why ? [`- **Why:** ${t.why}`] : []),
    "",
    "**Steps**",
    "",
    `1. Do step one of task ${t.number}.`,
    "",
    "**Done when:** it is done.",
    "",
  ].join("\n");

export const myTasksText = (tasks: TaskSpec[]) => `# Tasks on you: Made-up\n\n## Open\n\n${tasks.map(taskText).join("\n")}`;

/** A tracked code project with a git history of one commit and the given owner tasks. */
export async function bountyProject(box: Sandbox, name: string, tasks: TaskSpec[], done: number[] | null, now: Date): Promise<string> {
  const dir = makeFolder(box, name);
  git(dir, ["init", "-q", "-b", "main"]);
  mkdirSync(join(dir, "docs"));
  commit(dir, "a.txt", "1\n", "Add a", "2026-11-01T12:00:00Z");
  writeTasks(dir, tasks, done);
  const r = await act("project.track", { name, path: dir }, false, now);
  if (!r.result.ok) throw new Error(r.result.error.message);
  return dir;
}

export function writeTasks(dir: string, tasks: TaskSpec[], done: number[] | null) {
  writeFileSync(join(dir, "docs", "my-tasks.md"), myTasksText(tasks));
  const doneFile = join(dir, "docs", "my-tasks-done.md");
  if (done === null) rmSync(doneFile, { force: true });
  else writeFileSync(doneFile, `# Done tasks\n\n${done.map((n) => `- ${n}. Made-up task ${n} (done)`).join("\n")}\n`);
}

export const sync = async (now: Date, dryRun = false) => {
  const r = await act("sync.run", {}, dryRun, now);
  if (!r.result.ok) throw new Error(r.result.error.message);
  return r.result.data as { newEvents: number; xpGained: number };
};

export const readBounties = (box: Sandbox) => JSON.parse(readFileSync(join(box.home, "bounties.json"), "utf8")) as BountyFile;

export const readEvents = (box: Sandbox): GameEvent[] => {
  try {
    return readFileSync(join(box.home, "events.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as GameEvent);
  } catch {
    return [];
  }
};

export const minutesLater = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000);
