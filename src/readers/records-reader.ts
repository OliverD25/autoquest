import { loadSnapshot, saveSnapshot } from "../core/snapshot-store.js";
import type { Reader } from "./contract.js";
import { diffSnapshots, readRecordsSnapshot } from "./records/snapshot.js";

export const recordsReader: Reader = {
  id: "records",
  title: "Plan files",
  needs: "The project's roadmap, task queue, my-tasks and goal plan files in its own folder. Always on.",
  core: true,
  available: async () => ({ on: true }),
  async read(project, ctx) {
    const saved = await loadSnapshot(project.id);
    const next = await readRecordsSnapshot(project.id, ctx.now);
    const notes: string[] =
      saved === null
        ? [`${project.id}: first sync. Git history of the last 30 days is counted. The plan files are only a starting point, so they give no events yet.`]
        : [];
    if (next.myTasks && next.myTasks.done === undefined) {
      notes.push(`${project.id}: no done list (docs/my-tasks-done.md or a "## Done" part), so an owner task pays its bounty when it leaves the open list.`);
    }
    return {
      events: diffSnapshots(project.id, saved, next),
      notes,
      snapshot: next,
      apply: () => saveSnapshot(project.id, next),
    };
  },
};
