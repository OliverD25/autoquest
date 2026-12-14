import { z } from "zod";
import { readJson, writeJsonAtomic } from "../core/data-home.js";

const FILE = "judgements.json";

export const BONUS_SHARE = 0.25;

export const answerSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD"),
  recap: z.string().min(1).max(600),
  questNames: z.array(z.object({ eventId: z.string().min(1), name: z.string().min(1).max(80) })),
  bonus: z.object({ xp: z.number().int().min(0), reason: z.string() }),
  farming: z.array(z.object({ eventId: z.string().min(1), reason: z.string() })),
  /** XP for notes (wins on code projects with no link). Each is credited to the note's project. */
  noteRewards: z.array(z.object({ eventId: z.string().min(1), xp: z.number().int().min(0), reason: z.string() })).default([]),
});

export type JudgeAnswer = z.infer<typeof answerSchema>;

const judgementSchema = answerSchema.omit({ day: true }).extend({ appliedAt: z.string() });
const fileSchema = z.object({ version: z.literal(1), days: z.record(z.string(), judgementSchema) });

export type Judgement = z.infer<typeof judgementSchema>;
export type JudgementsFile = z.infer<typeof fileSchema>;

export async function loadJudgements(): Promise<JudgementsFile> {
  const raw = await readJson(FILE);
  return raw === null ? { version: 1, days: {} } : fileSchema.parse(raw);
}

export async function saveJudgements(file: JudgementsFile): Promise<void> {
  await writeJsonAtomic(FILE, file);
}

export function farmingIds(file: JudgementsFile): Set<string> {
  return new Set(Object.values(file.days).flatMap((j) => j.farming.map((f) => f.eventId)));
}

/** The XP the judge gave to notes on every judged day, by event id. */
export function noteRewardMap(file: JudgementsFile): Map<string, number> {
  return new Map(Object.values(file.days).flatMap((j) => j.noteRewards.map((r) => [r.eventId, r.xp] as const)));
}

export function maxBonus(ruleXp: number): number {
  return Math.floor(BONUS_SHARE * ruleXp);
}

/** The answer in a fixed order, so two equal answers compare equal. */
export function canonical(answer: Omit<JudgeAnswer, "day">): string {
  const byId = <T extends { eventId: string }>(list: T[]) => [...list].sort((a, b) => a.eventId.localeCompare(b.eventId));
  return JSON.stringify({
    recap: answer.recap,
    questNames: byId(answer.questNames),
    bonus: answer.bonus,
    farming: byId(answer.farming),
    noteRewards: byId(answer.noteRewards),
  });
}
