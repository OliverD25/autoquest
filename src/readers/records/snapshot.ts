import { createHash } from "node:crypto";
import type { GameEvent } from "../../core/events.js";
import { readMyTasks, type MyTasks } from "./my-tasks.js";
import { readQueue, type Queue } from "./queue.js";
import { readRoadmap, type Roadmap } from "./roadmap.js";

export type RecordsSnapshot = {
  roadmap: Roadmap | null;
  queue: Queue | null;
  myTasks: MyTasks | null;
  takenAt: string;
};

export async function readRecordsSnapshot(projectId: string, now: Date = new Date()): Promise<RecordsSnapshot> {
  const [roadmap, queue, myTasks] = await Promise.all([
    readRoadmap(projectId),
    readQueue(projectId),
    readMyTasks(projectId),
  ]);
  return { roadmap, queue, myTasks, takenAt: now.toISOString() };
}

const noonUtc = (date: string) => `${date}T12:00:00.000Z`;
const hash = (text: string) => createHash("sha1").update(text).digest("hex").slice(0, 12);

/** The first snapshot (prev = null) is only a starting point, so it gives no events. A part that was missing before gives none either. */
export function diffSnapshots(projectId: string, prev: RecordsSnapshot | null, next: RecordsSnapshot): GameEvent[] {
  if (!prev) return [];
  const events: GameEvent[] = [];

  if (prev.roadmap && next.roadmap) {
    const before = new Map(prev.roadmap.stages.map((s) => [s.id, s]));
    for (const stage of next.roadmap.stages) {
      const old = before.get(stage.id);
      // A stage first seen now is only a starting point: a restructured roadmap must not pay out its whole history.
      if (!old) continue;
      for (const point of stage.points) {
        if (!point.met) continue;
        if (old?.points.some((p) => p.met && p.text === point.text)) continue;
        events.push({
          id: `point:${projectId}:${stage.id}:${hash(point.text)}`,
          projectId,
          kind: "stage_point_ticked",
          at: point.metDate ? noonUtc(point.metDate) : next.takenAt,
          title: point.text,
          data: { stageId: stage.id, stageName: stage.name },
        });
      }
      if (stage.status === "done" && old?.status !== "done") {
        events.push({
          id: `stage:${projectId}:${stage.id}`,
          projectId,
          kind: "stage_done",
          at: stage.doneDate ? noonUtc(stage.doneDate) : next.takenAt,
          title: stage.name,
          data: { stageId: stage.id },
        });
      }
    }
  }

  if (prev.queue && next.queue) {
    const seen = new Set(prev.queue.done.map((d) => d.id));
    for (const done of next.queue.done) {
      if (seen.has(done.id)) continue;
      events.push({
        id: `queue:${projectId}:${done.id}`,
        projectId,
        kind: "queue_task_done",
        at: noonUtc(done.date),
        title: done.name,
        data: { taskId: done.id },
      });
    }
  }

  if (prev.myTasks && next.myTasks) {
    const stillOpen = new Set(next.myTasks.open.map((t) => t.number));
    for (const task of prev.myTasks.open) {
      if (stillOpen.has(task.number)) continue;
      events.push({
        id: `owner:${projectId}:${task.number}`,
        projectId,
        kind: "owner_task_closed",
        at: next.takenAt,
        title: task.title,
        data: { number: task.number },
      });
    }
  }
  return events;
}
