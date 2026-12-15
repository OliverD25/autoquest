import { z } from "zod";
import { readJson, writeJsonAtomic } from "./data-home.js";
import { localDate } from "./time.js";

const FILE = "rules.json";

/** XP for the home project of a shared tool, once per (tool, using project), when the using project proves the use. */
export const TOOL_USE_XP = 50;
const rulesSchema = z.object({ fairRulesFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

/** The first day the fair XP rules apply. Without a file it is today: nothing in the past changes. */
export async function loadFairRulesFrom(now: Date): Promise<string> {
  const raw = await readJson(FILE);
  return raw === null ? localDate(now) : rulesSchema.parse(raw).fairRulesFrom;
}

/** Writes rules.json once. A file that exists is never changed. */
export async function ensureRulesFile(now: Date): Promise<void> {
  if ((await readJson(FILE)) !== null) return;
  await writeJsonAtomic(FILE, { fairRulesFrom: localDate(now) });
}

/** Base XP of an owner task (a bounty) by its value 1 to 5. */
export const BOUNTY_BASE_XP = [20, 40, 70, 110, 160] as const;
/** Minutes a bounty takes by its kind, until Claude or the owner rates it. */
export const BOUNTY_MINUTES: Readonly<Record<string, number>> = { click: 5, command: 5, secret: 5, decision: 10, approval: 5, test: 20 };
export const BOUNTY_MINUTES_OTHER = 15;
/** From this many days after a task was added, each further day adds AGE_BONUS_PER_DAY, up to AGE_BONUS_MAX. */
export const AGE_BONUS_FROM_DAY = 4;
export const AGE_BONUS_PER_DAY = 0.05;
export const AGE_BONUS_MAX = 0.5;
/** A claim within this many minutes of the one before adds COMBO_STEP, up to COMBO_MAX. */
export const COMBO_WINDOW_MINUTES = 60;
export const COMBO_STEP = 0.1;
export const COMBO_MAX = 0.5;
/** Age, combo and priority bonuses of a bounty together: at most +100% of its base. */
export const BOUNTY_BONUS_CAP = 1;
export const DESK_CLEARED_XP = 30;
export const DAILY_THREE_XP = 30;

/** At most this many projects carry the priority mark at a time. */
export const MAX_PRIORITY_PROJECTS = 3;
/** Extra XP for every new event of a priority project. */
export const PRIORITY_BONUS = 0.25;
