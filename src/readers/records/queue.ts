import { readTrackedFile } from "../../core/path-guard.js";
import { keyValue, lines } from "./markdown.js";

export type QueueTask = { id: string; name: string; state: string; stage: string; size: string };
export type QueueDone = { id: string; name: string; date: string };
export type Queue = { open: QueueTask[]; done: QueueDone[] };

export function parseQueue(text: string): Queue {
  const queue: Queue = { open: [], done: [] };
  let section: "queue" | "done" | null = null;
  let task: QueueTask | null = null;

  for (const line of lines(text)) {
    if (line.startsWith("## ")) {
      section = /^## Queue\b/i.test(line) ? "queue" : /^## Done\b/i.test(line) ? "done" : null;
      task = null;
      continue;
    }
    if (section === "queue") {
      const heading = /^### (Q\d+)\.\s*(.*)$/.exec(line);
      if (heading) {
        task = { id: heading[1] ?? "", name: (heading[2] ?? "").trim(), state: "", stage: "", size: "" };
        queue.open.push(task);
        continue;
      }
      const kv = task ? keyValue(line) : null;
      if (task && kv && (kv.key === "state" || kv.key === "stage" || kv.key === "size")) task[kv.key] = kv.value;
    } else if (section === "done") {
      const done = /^-\s+(\d{4}-\d{2}-\d{2})\s+·\s+\**(Q\d+)\**\s+(.*?)(?:\s+·.*)?$/.exec(line.trim());
      if (done) queue.done.push({ id: done[2] ?? "", name: (done[3] ?? "").trim(), date: done[1] ?? "" });
    }
  }
  return queue;
}

export async function readQueue(projectId: string): Promise<Queue | null> {
  const text = await readTrackedFile(projectId, "docs/agents-tasks-queue.md");
  return text === null ? null : parseQueue(text);
}
