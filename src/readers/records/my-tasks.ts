import { readTrackedFile } from "../../core/path-guard.js";
import { keyValue, lines } from "./markdown.js";

export type OwnerTask = { number: number; title: string; state: string; kind: string };
export type MyTasks = { open: OwnerTask[] };

export function parseMyTasks(text: string): MyTasks {
  const result: MyTasks = { open: [] };
  let inOpen = false;
  let task: OwnerTask | null = null;

  for (const line of lines(text)) {
    if (line.startsWith("## ")) {
      inOpen = /^## Open\b/i.test(line);
      task = null;
      continue;
    }
    if (!inOpen) continue;
    const heading = /^### (\d+)\.\s*(.*)$/.exec(line);
    if (heading) {
      task = { number: Number(heading[1]), title: (heading[2] ?? "").trim(), state: "", kind: "" };
      result.open.push(task);
      continue;
    }
    const kv = task ? keyValue(line) : null;
    if (!task || !kv) continue;
    if (kv.key === "state") task.state = kv.value;
    if (kv.key === "kind") task.kind = kv.value.split("·")[0]?.trim() ?? "";
  }
  return result;
}

export async function readMyTasks(projectId: string): Promise<MyTasks | null> {
  const text = await readTrackedFile(projectId, "docs/my-tasks.md");
  return text === null ? null : parseMyTasks(text);
}
