import type { Rating } from "./bounty-store.js";
import {
  AGE_BONUS_FROM_DAY,
  AGE_BONUS_MAX,
  AGE_BONUS_PER_DAY,
  BOUNTY_BASE_XP,
  BOUNTY_BONUS_CAP,
  BOUNTY_MINUTES,
  BOUNTY_MINUTES_OTHER,
  COMBO_MAX,
  COMBO_STEP,
  PRIORITY_BONUS,
} from "./rules.js";
import { addDays, daysBetween, localDate } from "./time.js";

const BLOCKS = /waits? for this|blocks|release|stage|deploy/i;

/** The first value of a task, before Claude or the owner rates it. The same task always gets the same value. */
export function ruleRating(task: { title: string; why?: string; kind: string; state: string }, at: string): Rating {
  const kind = task.kind.trim().toLowerCase();
  const reasons: string[] = ["start 3"];
  let value = 3;
  if (BLOCKS.test(`${task.title} ${task.why ?? ""}`)) {
    value++;
    reasons.push("+1 other work waits for it");
  }
  if (kind === "decision" || kind === "approval") {
    value++;
    reasons.push(`+1 ${kind}`);
  }
  if (kind === "test" && /^looks done/i.test(task.state.trim())) {
    value--;
    reasons.push("-1 test that looks done");
  }
  value = Math.max(1, Math.min(5, value));
  return { value, minutes: BOUNTY_MINUTES[kind] ?? BOUNTY_MINUTES_OTHER, reason: `rule: ${reasons.join(", ")}`, key: false, by: "rule", at };
}

export function baseXpOfValue(value: number): number {
  return BOUNTY_BASE_XP[Math.max(1, Math.min(5, value)) - 1] ?? BOUNTY_BASE_XP[2];
}

export function ageBonus(ageDays: number): number {
  if (ageDays < AGE_BONUS_FROM_DAY) return 0;
  return Math.min(AGE_BONUS_MAX, round2((ageDays - AGE_BONUS_FROM_DAY + 1) * AGE_BONUS_PER_DAY));
}

export function comboBonus(step: number): number {
  return Math.min(COMBO_MAX, round2(step * COMBO_STEP));
}

export type RewardBreakdown = { value: number; base: number; ageBonus: number; combo: number; priority: number; bonus: number; reward: number };

/** XP of one bounty. All bonuses together are capped at +100% of the base; streak bonuses of the engine apply after. */
export function bountyReward(args: { value: number; ageDays: number; comboStep: number; priority: boolean }): RewardBreakdown {
  const base = baseXpOfValue(args.value);
  const age = ageBonus(args.ageDays);
  const combo = comboBonus(args.comboStep);
  const priority = args.priority ? PRIORITY_BONUS : 0;
  const bonus = Math.min(BOUNTY_BONUS_CAP, round2(age + combo + priority));
  return { value: args.value, base, ageBonus: age, combo, priority, bonus, reward: Math.round(base * (1 + bonus)) };
}

/** Whole days since the task was added (or first seen when the file has no date). */
export function ageDaysOf(bounty: { added: string | null; firstSeen: string }, today: string): number {
  const from = bounty.added ?? localDate(new Date(bounty.firstSeen));
  return Math.max(0, daysBetween(from, today));
}

/** ISO week of a YYYY-MM-DD day, as "2026-W51". */
export function isoWeek(day: string): string {
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  const thursday = addDays(day, 3 - weekday);
  const year = thursday.slice(0, 4);
  const week = Math.floor(daysBetween(`${year}-01-01`, thursday) / 7) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
