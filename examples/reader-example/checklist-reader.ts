import { createHash } from "node:crypto";
import { readTrackedFile } from "../../src/core/path-guard.js";
import type { GameEvent } from "../../src/core/events.js";
import type { Reader } from "../../src/readers/contract.js";
import { readProjectState, saveProjectState } from "../../src/readers/store.js";

const FILE = "docs/checklist.md";
const DONE_LINE = /^\s*[-*]\s+\[[xX]\]\s+(.+?)\s*$/;

/** The done lines of the file. The id comes from the text, so the same line always gives the same id. */
export function doneItems(text: string): Map<string, string> {
  const items = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const title = DONE_LINE.exec(line)?.[1];
    if (title) items.set(createHash("sha1").update(title).digest("hex").slice(0, 12), title.slice(0, 120));
  }
  return items;
}

/** An example reader: every checked line in docs/checklist.md of a tracked project is one finished task. */
export const checklistReader: Reader = {
  id: "checklist",
  title: "Checklist file",
  needs: 'A file docs/checklist.md in the project folder, with lines like "- [x] Write the intro".',
  async available() {
    return { on: true };
  },
  async read(project, ctx) {
    // Reads only inside the tracked project's folder. The path guard refuses anything that leaves it.
    const text = await readTrackedFile(project.id, FILE);
    if (text === null) return { events: [], notes: [] };
    const items = doneItems(text);
    const saved = await readProjectState(ctx, "checklist", project.id);
    const known = Array.isArray(saved?.known) ? new Set(saved.known.map(String)) : null;
    // First run: remember what is done now and give nothing for it. Old facts earn no XP.
    const fresh = known === null ? [] : [...items].filter(([id]) => !known.has(id));
    const events: GameEvent[] = fresh.map(([id, title]) => ({
      id: `checklist:${project.id}:${id}`,
      projectId: project.id,
      kind: "queue_task_done",
      at: ctx.now.toISOString(),
      title,
      data: { source: FILE },
    }));
    return {
      events,
      notes: known === null ? [`${project.id}: checked lines in ${FILE} are remembered and give nothing. New ones count.`] : [],
      // Runs only in a real sync. A dry run never saves what the reader remembers.
      apply: () => saveProjectState(ctx, "checklist", project.id, { known: [...new Set([...(known ?? []), ...items.keys()])].sort() }),
    };
  },
};
