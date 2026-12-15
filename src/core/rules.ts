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
