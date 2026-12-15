import { loadEvents, onlyNewEvents, appendEvents, sortEvents } from "./event-log.js";
import type { GameEvent } from "./events.js";
import { loadFigureChoice } from "./character-store.js";
import { loadBounties, saveBounties } from "./bounty-store.js";
import { planBounties } from "./bounty-sync.js";
import { loadGroups } from "./groups.js";
import { readJson, readText, writeJsonAtomic, writeTextAtomic } from "./data-home.js";
import { farmingIds, loadJudgements, noteRewardMap } from "../judge/store.js";
import { loadFairRulesFrom } from "./rules.js";
import { scoreEvents, totalXp } from "./scoring.js";
import { loadSnapshot } from "./snapshot-store.js";
import { buildState } from "./state.js";
import type { GameState } from "./state-schema.js";
import { loadTasks, taskEvents } from "./tasks.js";
import { checkTools } from "./tool-proof.js";
import { loadTracked } from "./tracked.js";
import { readers } from "../readers/index.js";
import { makeReaderContext } from "../readers/outside.js";
import type { RecordsSnapshot } from "../readers/records/snapshot.js";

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

function shortReason(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).split("\n")[0]?.slice(0, 160) ?? "unknown";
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
  const applies: Array<() => Promise<void>> = [];
  const ctx = makeReaderContext(now, since);

  const codeProjects = projects.filter((p) => p.kind === "code");
  for (const project of codeProjects) snapshots[project.id] = await loadSnapshot(project.id);
  const previous = { ...snapshots };

  for (const reader of readers) {
    const mine = codeProjects.filter((p) => reader.appliesTo?.(p) ?? true);
    if (mine.length === 0) continue;
    let availability: Awaited<ReturnType<typeof reader.available>>;
    try {
      availability = await reader.available(ctx);
    } catch (err) {
      availability = { on: false, reason: shortReason(err) };
    }
    if (!availability.on) {
      notes.push(`reader ${reader.id} is off: ${availability.reason ?? "not available"}`);
      continue;
    }
    for (const project of mine) {
      try {
        const result = await reader.read(project, ctx);
        found.push(...result.events);
        notes.push(...result.notes);
        if (result.apply) applies.push(result.apply);
        if (result.snapshot) snapshots[project.id] = result.snapshot;
      } catch (err) {
        const reason = shortReason(err);
        if (reader.core && !skipped.some((s) => s.projectId === project.id)) skipped.push({ projectId: project.id, reason });
        notes.push(`reader ${reader.id} failed for ${project.id}: ${reason}`);
      }
    }
  }
  found.push(...(await taskEvents(null)));
  const toolCheck = await checkTools(projects, now);
  found.push(...toolCheck.events);

  const existing = await loadEvents();
  const bounties = planBounties({ file: await loadBounties(), projects: codeProjects, previous, next: snapshots, knownEventIds: new Set(existing.map((e) => e.id)), now });
  found.push(...bounties.events);
  const priority = new Set(projects.filter((p) => p.priority === true).map((p) => p.id));
  // The mark at the time of this sync decides the bonus; a bounty has it inside its own reward.
  const newEvents = onlyNewEvents(existing, sortEvents(found)).map((e) =>
    e.projectId !== null && priority.has(e.projectId) && e.kind !== "owner_task_closed" ? { ...e, data: { ...e.data, priorityBonus: true } } : e,
  );
  const all = sortEvents([...existing, ...newEvents]);
  const fairRulesFrom = await loadFairRulesFrom(now);
  const judgements = await loadJudgements();
  const options = { fairRulesFrom, farming: farmingIds(judgements), noteRewards: noteRewardMap(judgements) };
  const xpGained = totalXp(scoreEvents(all, options)) - totalXp(scoreEvents(existing, options));

  const state = buildState({ projects, groups, events: all, tasks: (await loadTasks()).tasks, snapshots, fairRulesFrom, judgements, figure: await loadFigureChoice(), tools: toolCheck.views, bounties: bounties.file }, now);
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
      for (const save of applies) await save();
      if (bounties.changed) await saveBounties(bounties.file);
      await writeJsonAtomic(SYNC_FILE, { lastSyncAt: now.toISOString() });
      if (stateChanged) await writeTextAtomic(STATE_FILE, text);
    },
  };
}
