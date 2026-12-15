import { ageDaysOf, bountyReward } from "./bounty-rules.js";
import { bountyKey, type Bounty, type BountyFile, type Slot, type TodayPick } from "./bounty-store.js";
import type { TrackedProject } from "./tracked.js";

/** Everything the screen needs about one bounty. `reward` is today's XP with the age and priority bonus, before any combo. */
export type BountyView = {
  projectId: string;
  projectName: string;
  number: number;
  title: string;
  kind: string;
  state: string;
  status: Bounty["status"];
  waiting: boolean;
  waitText: string | null;
  added: string | null;
  ageDays: number;
  value: number;
  minutes: number;
  reason: string;
  unlocks: string | null;
  key: boolean;
  by: Bounty["rating"]["by"];
  reward: number;
  base: number;
  steps: string;
  why: string;
  doneWhen: string;
  claimedAt: string | null;
  /** XP the claim paid, or null (not claimed, or paid under the old flat rule). */
  xp: number | null;
};

export function bountyView(b: Bounty, project: Pick<TrackedProject, "name" | "priority"> | undefined, today: string): BountyView {
  const ageDays = ageDaysOf(b, today);
  const { base, reward } = bountyReward({ value: b.rating.value, ageDays, comboStep: 0, priority: project?.priority === true });
  return {
    projectId: b.project,
    projectName: project?.name ?? b.project,
    number: b.number,
    title: b.title,
    kind: b.kind,
    state: b.state,
    status: b.status,
    waiting: b.waiting,
    waitText: b.waitText ?? null,
    added: b.added,
    ageDays,
    value: b.rating.value,
    minutes: b.rating.minutes,
    reason: b.rating.reason,
    unlocks: b.rating.unlocks ?? null,
    key: b.rating.key,
    by: b.rating.by,
    reward,
    base,
    steps: b.steps,
    why: b.why,
    doneWhen: b.doneWhen,
    claimedAt: b.claimedAt ?? null,
    xp: b.xp ?? null,
  };
}

const byReward = (a: BountyView, b: BountyView) =>
  b.reward - a.reward || b.ageDays - a.ageDays || a.projectId.localeCompare(b.projectId) || a.number - b.number;

/** The views of the bounties of tracked projects, the best reward first. */
export function bountyViews(file: BountyFile, projects: TrackedProject[], today: string): BountyView[] {
  const byId = new Map(projects.map((p) => [p.id, p]));
  return file.bounties
    .filter((b) => byId.has(b.project))
    .map((b) => bountyView(b, byId.get(b.project), today))
    .sort(byReward);
}

export const isOpen = (v: BountyView) => v.status === "open" && !v.waiting;

const keyOf = (v: { projectId: string; number: number }) => bountyKey(v.projectId, v.number);

/** The order in which a slot picks: quick is the lowest minutes, value the highest reward, old the oldest. */
const RANK: Record<Slot, (a: BountyView, b: BountyView) => number> = {
  quick: (a, b) => a.minutes - b.minutes || byReward(a, b),
  value: byReward,
  old: (a, b) => b.ageDays - a.ageDays || byReward(a, b),
};

export function bestFor(slot: Slot, candidates: BountyView[], exclude: ReadonlySet<string>): BountyView | null {
  return [...candidates].filter((v) => isOpen(v) && !exclude.has(keyOf(v))).sort(RANK[slot])[0] ?? null;
}

/** Today's three: one quick, one high value, one old, each a different open bounty; fewer when fewer exist. */
export function pickToday(views: BountyView[]): TodayPick[] {
  const taken = new Set<string>();
  const picks: TodayPick[] = [];
  for (const slot of ["quick", "value", "old"] as const) {
    const best = bestFor(slot, views, taken);
    if (!best) continue;
    taken.add(keyOf(best));
    picks.push({ slot, project: best.projectId, number: best.number });
  }
  return picks;
}

export type BountyBlock = {
  open: BountyView[];
  waiting: BountyView[];
  claimedRecent: BountyView[];
  today: { date: string; picks: Array<BountyView & { slot: Slot; done: boolean }>; swapsLeft: number; done: boolean };
  totals: { open: number; waiting: number; xpOpen: number };
};

export const SWAPS_PER_DAY = 1;

export function bountyBlock(file: BountyFile, projects: TrackedProject[], today: string): BountyBlock {
  const views = bountyViews(file, projects, today);
  const byKey = new Map(views.map((v) => [keyOf(v), v]));
  const open = views.filter(isOpen);
  const waiting = views.filter((v) => v.status === "open" && v.waiting);
  const claimed = views
    .filter((v) => v.status === "claimed" && v.claimedAt !== null)
    .sort((a, b) => (b.claimedAt ?? "").localeCompare(a.claimedAt ?? "") || keyOf(a).localeCompare(keyOf(b)))
    .slice(0, 10);
  const day = file.today?.date === today ? file.today : null;
  const picks = (day?.picks ?? []).flatMap((p) => {
    const view = byKey.get(bountyKey(p.project, p.number));
    return view ? [{ ...view, slot: p.slot, done: view.status === "claimed" }] : [];
  });
  return {
    open,
    waiting,
    claimedRecent: claimed,
    today: {
      date: today,
      picks,
      swapsLeft: Math.max(0, SWAPS_PER_DAY - (day?.swapsUsed ?? 0)),
      done: picks.length === 3 && picks.every((p) => p.done),
    },
    totals: { open: open.length, waiting: waiting.length, xpOpen: open.reduce((s, v) => s + v.reward, 0) },
  };
}
