import { readJson, writeJsonAtomic } from "./data-home.js";
import type { RecordsSnapshot } from "../readers/records/snapshot.js";

const fileOf = (projectId: string) => `snapshots/${projectId}.json`;

export async function loadSnapshot(projectId: string): Promise<RecordsSnapshot | null> {
  try {
    const raw = (await readJson(fileOf(projectId))) as Partial<RecordsSnapshot> | null;
    if (raw === null || typeof raw.takenAt !== "string") return null;
    return { roadmap: raw.roadmap ?? null, queue: raw.queue ?? null, myTasks: raw.myTasks ?? null, goalPlans: raw.goalPlans ?? null, takenAt: raw.takenAt };
  } catch {
    return null;
  }
}

export async function saveSnapshot(projectId: string, snapshot: RecordsSnapshot): Promise<void> {
  await writeJsonAtomic(fileOf(projectId), snapshot);
}
