import { bountyKey, type BountyFile, type Slot } from "./bounty-store.js";
import { bestFor, bountyViews, pickToday, SWAPS_PER_DAY } from "./bounty-view.js";
import { RuleError } from "./result.js";
import type { TrackedProject } from "./tracked.js";

/** Today's picks, made once per local day and then kept. Returns a new file; the old one is not changed. */
export function ensureToday(file: BountyFile, projects: TrackedProject[], today: string): BountyFile {
  if (file.today?.date === today) return file;
  return { ...file, today: { date: today, picks: pickToday(bountyViews(file, projects, today)), swapsUsed: 0, swappedOut: [] } };
}

/** Replaces one pick of today with the next best bounty of the same kind. Once per day. */
export function swapPick(file: BountyFile, projects: TrackedProject[], today: string, slot: Slot): BountyFile {
  const current = ensureToday(file, projects, today);
  const day = current.today!;
  if (day.swapsUsed >= SWAPS_PER_DAY) throw new RuleError("no_swap_left", "Today's swap is used. A new pick comes tomorrow.");
  const index = day.picks.findIndex((p) => p.slot === slot);
  const old = day.picks[index];
  if (!old) throw new RuleError("no_pick", `Today has no "${slot}" pick to swap.`);
  const views = bountyViews(current, projects, today);
  const oldKey = bountyKey(old.project, old.number);
  if (views.find((v) => v.projectId === old.project && v.number === old.number)?.status === "claimed") {
    throw new RuleError("pick_done", `The "${slot}" pick is already done. Only an open pick can be swapped.`);
  }
  const exclude = new Set([...day.picks.map((p) => bountyKey(p.project, p.number)), ...day.swappedOut]);
  const best = bestFor(slot, views, exclude);
  if (!best) throw new RuleError("nothing_to_swap", `No other open bounty fits the "${slot}" pick.`);
  const picks = day.picks.map((p, i) => (i === index ? { slot, project: best.projectId, number: best.number } : p));
  return { ...current, today: { ...day, picks, swapsUsed: day.swapsUsed + 1, swappedOut: [...day.swappedOut, oldKey] } };
}
