import { loadEvents, onlyNewEvents, appendEvents, sortEvents } from "./event-log.js";
import type { GameEvent } from "./events.js";
import { loadFigureChoice } from "./character-store.js";
import { loadGroups } from "./groups.js";
import { readJson, readText, writeJsonAtomic, writeTextAtomic } from "./data-home.js";
import { farmingIds, loadJudgements, noteRewardMap } from "../judge/store.js";
import { loadFairRulesFrom } from "./rules.js";
import { scoreEvents, totalXp } from "./scoring.js";
import { loadSnapshot, saveSnapshot } from "./snapshot-store.js";
import { buildState } from "./state.js";
import type { GameState } from "./state-schema.js";
import { loadTasks, taskEvents } from "./tasks.js";
import { checkTools } from "./tool-proof.js";
import { loadTracked } from "./tracked.js";
import { readGitEvents } from "../readers/git.js";
import { diffSnapshots, readRecordsSnapshot, type RecordsSnapshot } from "../readers/records/snapshot.js";

const DAY_MS = 86_400_000;
export const STATE_FILE = "state.json";
const SYNC_FILE = "sync.json";

export type SyncPlan = {
  newEvents: GameEvent[];
  xpGained: number;
  stateChanged: boolean;
  stateExisted: boolean;
  skipped: Array<{ projectId: string; reason: string }>;
  notes: string[];
  state: GameState;
  /** Saves the log, the snapshots, sync.json and (only when it changed) state.json. */
  apply: () => Promise<void>;
};

export function stateText(state: GameState): string {
  return `${JSON.stringify(state, null, 2)}\n`;
}

async function lastSyncAt(): Promise<string | null> {
  const raw = (await readJson(SYNC_FILE)) as { lastSyncAt?: unknown } | null;
  return typeof raw?.lastSyncAt === "string" ? raw.lastSyncAt : null;
}

/** Reads everything and works out the result without writing anything. */
export async function planSync(now: Date): Promise<SyncPlan> {
  const projects = (await loadTracked()).projects;
  const groups = (await loadGroups()).file.groups;
  const last = await lastSyncAt();
  const since = last === null ? null : new Date(Date.parse(last) - 2 * DAY_MS).toISOString();

  const found: GameEvent[] = [];
  const skipped: SyncPlan["skipped"] = [];
  const notes: string[] = [];
  const snapshots: Record<string, RecordsSnapshot | null> = {};
  const fresh = new Map<string, RecordsSnapshot>();

  for (const project of projects) {
    if (project.kind !== "code") continue;
    const saved = await loadSnapshot(project.id);
    snapshots[project.id] = saved;
    try {
      const git = await readGitEvents(project.id, since, now);
      const next = await readRecordsSnapshot(project.id, now);
      found.push(...git, ...diffSnapshots(project.id, saved, next));
      fresh.set(project.id, next);
      snapshots[project.id] = next;
      if (saved === null) {
        notes.push(
          `${project.id}: first sync. Git history of the last 30 days is counted. The plan files are only a starting point, so they give no events yet.`,
        );
      }
    } catch (err) {
      skipped.push({ projectId: project.id, reason: err instanceof Error ? err.message : String(err) });
    }
  }
  found.push(...(await taskEvents(null)));
  const toolCheck = await checkTools(projects, now);
  found.push(...toolCheck.events);

  const existing = await loadEvents();
  const newEvents = onlyNewEvents(existing, sortEvents(found));
  const all = sortEvents([...existing, ...newEvents]);
  const fairRulesFrom = await loadFairRulesFrom(now);
  const judgements = await loadJudgements();
  const options = { fairRulesFrom, farming: farmingIds(judgements), noteRewards: noteRewardMap(judgements) };
  const xpGained = totalXp(scoreEvents(all, options)) - totalXp(scoreEvents(existing, options));

  const state = buildState({ projects, groups, events: all, tasks: (await loadTasks()).tasks, snapshots, fairRulesFrom, judgements, figure: await loadFigureChoice(), tools: toolCheck.views }, now);
  const text = stateText(state);
  const onDisk = await readText(STATE_FILE);
  const stateChanged = (onDisk ?? "").replace(/\r\n/g, "\n") !== text;

  return {
    newEvents,
    xpGained,
    stateChanged,
    stateExisted: onDisk !== null,
    skipped,
    notes,
    state,
    apply: async () => {
      await appendEvents(newEvents);
      await toolCheck.apply();
      for (const [id, snapshot] of fresh) await saveSnapshot(id, snapshot);
      await writeJsonAtomic(SYNC_FILE, { lastSyncAt: now.toISOString() });
      if (stateChanged) await writeTextAtomic(STATE_FILE, text);
    },
  };
}
