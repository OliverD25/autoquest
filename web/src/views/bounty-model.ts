import { plural } from "../format.js";
import type { GameState } from "../types.js";

/** Pure parts of the Bounties screen: the address, the filters, the order and the card texts. No DOM here, so tests run in node. */

export type BountiesBlock = NonNullable<GameState["bounties"]>;
export type Bounty = BountiesBlock["open"][number];
export type TodayPick = BountiesBlock["today"]["picks"][number];
export type MinutesFilter = 5 | 15 | 30;

export type BountyQuery = {
  priority: boolean;
  min: MinutesFilter | null;
  project: string | null;
  open: string | null;
};

export const NO_QUERY: BountyQuery = { priority: false, min: null, project: null, open: null };
export const MINUTES_FILTERS: MinutesFilter[] = [5, 15, 30];

export const bountyKey = (b: { projectId: string; number: number }): string => `${b.projectId}:${b.number}`;

function queryPart(hash: string): URLSearchParams {
  const at = hash.indexOf("?");
  return new URLSearchParams(at < 0 ? "" : hash.slice(at + 1));
}

export function parseBountyQuery(hash: string): BountyQuery {
  const q = queryPart(hash);
  const min = Number(q.get("min"));
  return {
    priority: q.get("priority") === "1",
    min: (MINUTES_FILTERS as number[]).includes(min) ? (min as MinutesFilter) : null,
    project: q.get("project") || null,
    open: q.get("open") || null,
  };
}

export function bountiesHash(query: Partial<BountyQuery>): string {
  const q = new URLSearchParams();
  if (query.priority) q.set("priority", "1");
  if (query.min) q.set("min", String(query.min));
  if (query.project) q.set("project", query.project);
  if (query.open) q.set("open", query.open);
  const text = q.toString();
  return text ? `#/bounties?${text}` : "#/bounties";
}

/** Main keeps only one filter in its address: "Priority only". */
export const mainPriorityOn = (hash: string): boolean => /^#\/?(\?|$)/.test(hash) && queryPart(hash).get("priority") === "1";
export const mainHash = (priority: boolean): string => (priority ? "#/?priority=1" : "#/");

export function priorityIds(state: GameState): Set<string> {
  return new Set(state.priorityProjects ?? state.projects.filter((p) => p.priority === true).map((p) => p.id));
}

export function matchesMinutes(minutes: number, filter: MinutesFilter | null): boolean {
  if (filter === null) return true;
  return filter === 30 ? minutes >= 30 : minutes <= filter;
}

export const byReward = (a: Bounty, b: Bounty): number =>
  b.reward - a.reward || b.ageDays - a.ageDays || a.projectId.localeCompare(b.projectId) || a.number - b.number;

export type BountyScreen = {
  empty: boolean;
  totals: BountiesBlock["totals"];
  today: BountiesBlock["today"] | null;
  open: Bounty[];
  waiting: Bounty[];
  claimed: Bounty[];
  cleanDesk: Array<{ id: string; name: string }>;
  priority: Set<string>;
};

/** What the screen shows for this query. A state from before the bounties (no block) is simply empty. */
export function bountyScreen(state: GameState, query: BountyQuery): BountyScreen {
  const block = state.bounties;
  const priority = priorityIds(state);
  const keep = (projectId: string) => (!query.priority || priority.has(projectId)) && (query.project === null || query.project === projectId);
  const pick = (list: readonly Bounty[] | undefined, minutes: boolean) =>
    (list ?? []).filter((b) => keep(b.projectId) && (!minutes || matchesMinutes(b.minutes, query.min))).sort(byReward);
  const empty = !block || (block.open.length + block.waiting.length + block.claimedRecent.length + block.today.picks.length === 0);
  return {
    empty,
    totals: block?.totals ?? { open: 0, waiting: 0, xpOpen: 0 },
    today: block && block.today.picks.length > 0 ? block.today : null,
    open: pick(block?.open, true),
    waiting: pick(block?.waiting, true),
    claimed: (block?.claimedRecent ?? []).filter((b) => keep(b.projectId)),
    cleanDesk: state.projects.filter((p) => p.deskClear === true && keep(p.id)).map((p) => ({ id: p.id, name: p.name })),
    priority,
  };
}

export function totalsLine(totals: BountiesBlock["totals"]): string {
  return `${totals.open} open · ${totals.waiting} waiting · ${totals.xpOpen} XP on the board`;
}

export const TODAY_BONUS_XP = 30;

export function todayLine(today: BountiesBlock["today"]): string {
  const done = today.picks.filter((p) => p.done).length;
  const parts = [`${done} of ${today.picks.length} done`];
  if (today.picks.length >= 3) parts.push(`all three: +${TODAY_BONUS_XP} XP`);
  parts.push(`${today.swapsLeft} ${today.swapsLeft === 1 ? "swap" : "swaps"} left`);
  return parts.join(" · ");
}

export function slotLabel(pick: TodayPick): string {
  if (pick.slot === "quick") return `Quick · ${pick.minutes} min`;
  if (pick.slot === "value") return `High value · ${pick.minutes} min`;
  return `Old · open ${plural(pick.ageDays, "day")}`;
}

const PRIORITY_PERCENT = 25;
const AGE_STEP = 5;
const AGE_MAX = 50;

/**
 * The age bonus in percent, found from the reward and the base with the priority part taken out. Null when no age percent
 * gives exactly this reward: then the screen shows no percent at all rather than a wrong one.
 */
export function agePercent(b: Pick<Bounty, "reward" | "base">, priority: boolean): number | null {
  const extra = priority ? PRIORITY_PERCENT : 0;
  for (let p = 0; p <= AGE_MAX; p += AGE_STEP) {
    if (Math.round((b.base * (100 + p + extra)) / 100) === b.reward) return p;
  }
  return null;
}

export type CardText = { meta: string; reason: string | null; ruleGuess: boolean; keyLine: string | null };

export function cardText(b: Bounty, priority: boolean): CardText {
  const parts = [`Value ${b.value} of 5`, b.kind, `${b.minutes} min`];
  const age = agePercent(b, priority);
  if (age !== null && age > 0) parts.push(`open ${plural(b.ageDays, "day")}, +${age}%`);
  else if (age === null && b.ageDays >= 4) parts.push(`open ${plural(b.ageDays, "day")}`);
  if (priority && age !== null) parts.push(`+${PRIORITY_PERCENT}% priority`);
  const ruleGuess = b.by === "rule";
  return {
    meta: parts.join(" · "),
    reason: !ruleGuess && b.reason.trim() ? `Reason: ${b.reason.trim()}` : null,
    ruleGuess,
    keyLine: b.key ? (b.unlocks ? `Key task · unlocks ${b.unlocks}` : "Key task") : null,
  };
}

export const waitLine = (b: Bounty): string => `Waits: ${b.waitText?.trim() || "another step first"}`;

export const tasksOnYou = (n: number): string => (n === 1 ? "1 task on you" : `${n} tasks on you`);

export function shortDay(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
