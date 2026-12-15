import { ageDaysOf, bountyReward, isoWeek, ruleRating } from "./bounty-rules.js";
import { bountyKey, sortBounties, type Bounty, type BountyFile } from "./bounty-store.js";
import { ensureToday } from "./bounty-today.js";
import type { GameEvent } from "./events.js";
import { COMBO_WINDOW_MINUTES } from "./rules.js";
import { localDate } from "./time.js";
import type { TrackedProject } from "./tracked.js";
import { isWaiting, type OwnerTask } from "../readers/records/my-tasks.js";
import type { RecordsSnapshot } from "../readers/records/snapshot.js";

export type BountyPlan = { file: BountyFile; events: GameEvent[]; changed: boolean };

const fieldsOf = (task: OwnerTask) => ({
  title: task.title,
  kind: task.kind,
  state: task.state,
  waiting: isWaiting(task),
  ...(isWaiting(task) ? { waitText: task.wait ?? task.state } : {}),
  added: task.added ?? null,
  steps: task.steps ?? "",
  why: task.why ?? "",
  doneWhen: task.doneWhen ?? "",
});

function upsert(found: Bounty | undefined, project: string, task: OwnerTask, now: string, firstSeen: string): Bounty {
  const fields = fieldsOf(task);
  if (!found) return { project, number: task.number, ...fields, firstSeen, rating: ruleRating(task, now), status: "open" };
  const next: Bounty = { ...found, ...fields };
  if (!fields.waiting) delete next.waitText;
  if (found.rating.by === "rule") {
    const rule = ruleRating(task, now);
    const same = rule.value === found.rating.value && rule.minutes === found.rating.minutes && rule.reason === found.rating.reason;
    next.rating = same ? found.rating : rule;
  }
  if (found.status === "dropped") {
    next.status = "open";
    delete next.closedAt;
  }
  return next;
}

const ownerId = (b: { project: string; number: number }) => `owner:${b.project}:${b.number}`;

const openCount = (snapshot: RecordsSnapshot | null | undefined) =>
  snapshot?.myTasks ? snapshot.myTasks.open.filter((t) => !isWaiting(t)).length : null;

/**
 * Brings bounties.json up to date with the my-tasks files and finds the bounty events.
 * A task pays when it leaves the open list and is in the done file; without any done list, when it leaves the list.
 * Pure: nothing is written here.
 */
export function planBounties(input: {
  file: BountyFile;
  projects: TrackedProject[];
  previous: Record<string, RecordsSnapshot | null>;
  next: Record<string, RecordsSnapshot | null>;
  knownEventIds: ReadonlySet<string>;
  now: Date;
}): BountyPlan {
  const nowIso = input.now.toISOString();
  const today = localDate(input.now);
  const before = JSON.stringify(input.file);
  const entries = new Map(input.file.bounties.map((b) => [bountyKey(b.project, b.number), structuredClone(b)]));
  const events: GameEvent[] = [];
  const claims: Bounty[] = [];
  const known = (id: string) => input.knownEventIds.has(id) || events.some((e) => e.id === id);

  for (const project of input.projects) {
    const mine = input.next[project.id]?.myTasks;
    if (!mine) continue;
    const prev = input.previous[project.id];
    const openNow = new Set(mine.open.map((t) => t.number));
    const done = mine.done === undefined ? null : new Set(mine.done);

    // Tasks seen open before this change existed: a data home with no bounties.json still pays their close.
    for (const task of prev?.myTasks?.open ?? []) {
      const key = bountyKey(project.id, task.number);
      if (!openNow.has(task.number) && !entries.has(key)) entries.set(key, upsert(undefined, project.id, task, nowIso, prev?.takenAt ?? nowIso));
    }
    for (const task of mine.open) {
      const key = bountyKey(project.id, task.number);
      const found = entries.get(key);
      if (found?.status === "claimed") continue;
      entries.set(key, upsert(found, project.id, task, nowIso, nowIso));
    }
    for (const entry of entries.values()) {
      if (entry.project !== project.id || entry.status === "claimed" || openNow.has(entry.number)) continue;
      // A task the log already paid (under the old flat rule) is claimed whatever the done file says.
      if (done === null || done.has(entry.number) || known(ownerId(entry))) claims.push(entry);
      else if (entry.status === "open") {
        entry.status = "dropped";
        entry.closedAt = nowIso;
      }
    }

    const was = openCount(prev);
    const week = isoWeek(today);
    const deskId = `desk:${project.id}:${week}`;
    if (was !== null && was > 0 && openCount(input.next[project.id]) === 0 && !known(deskId)) {
      events.push({ id: deskId, projectId: project.id, kind: "desk_cleared", at: nowIso, title: "Clean desk: no task waits for you", data: { week } });
    }
  }

  let combo = input.file.combo;
  const byId = new Map(input.projects.map((p) => [p.id, p]));
  for (const entry of claims.sort((a, b) => a.number - b.number || a.project.localeCompare(b.project))) {
    const id = ownerId(entry);
    entry.status = "claimed";
    entry.claimedAt = nowIso;
    delete entry.closedAt;
    // Paid already under the old flat rule: never pay twice.
    if (known(id)) continue;
    const inRow = combo !== null && input.now.getTime() - Date.parse(combo.lastAt) <= COMBO_WINDOW_MINUTES * 60_000;
    const step = inRow && combo ? combo.step + 1 : 0;
    const r = bountyReward({ value: entry.rating.value, ageDays: ageDaysOf(entry, today), comboStep: step, priority: byId.get(entry.project)?.priority === true });
    entry.xp = r.reward;
    combo = { lastAt: nowIso, step };
    events.push({
      id,
      projectId: entry.project,
      kind: "owner_task_closed",
      at: nowIso,
      title: entry.title,
      data: { number: entry.number, ...r, by: entry.rating.by },
    });
  }

  const file = ensureToday({ ...input.file, bounties: sortBounties([...entries.values()]), combo }, input.projects, today);
  const picks = file.today?.picks ?? [];
  const dailyId = `daily3:${today}`;
  const claimed = (p: { project: string; number: number }) => entries.get(bountyKey(p.project, p.number))?.status === "claimed";
  if (picks.length === 3 && picks.every(claimed) && !known(dailyId)) {
    events.push({ id: dailyId, projectId: null, kind: "daily_three", at: nowIso, title: "Today's three: all done", data: { date: today } });
  }
  return { file, events, changed: JSON.stringify(file) !== before };
}
