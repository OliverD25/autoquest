import { z } from "zod";
import { readJson, writeJsonAtomic } from "./data-home.js";
import { RuleError } from "./result.js";

const FILE = "bounties.json";

export const ratingSchema = z.object({
  value: z.number().int().min(1).max(5),
  minutes: z.number().int().positive(),
  reason: z.string(),
  /** What finishing the task opens up, in plain words. */
  unlocks: z.string().optional(),
  /** A key task: other work waits for it. */
  key: z.boolean(),
  by: z.enum(["rule", "judge", "owner"]),
  at: z.string(),
});

/** One task that waits for the owner in a tracked project. Its texts are private: this file lives only in the data home. */
const bountySchema = z.object({
  project: z.string(),
  number: z.number().int(),
  title: z.string(),
  kind: z.string(),
  state: z.string(),
  waiting: z.boolean(),
  waitText: z.string().optional(),
  added: z.string().nullable(),
  firstSeen: z.string(),
  steps: z.string(),
  why: z.string(),
  doneWhen: z.string(),
  rating: ratingSchema,
  /** dropped: the task left the open list but is not in the done file (yet). It pays when it shows up there. */
  status: z.enum(["open", "dropped", "claimed"]),
  closedAt: z.string().optional(),
  claimedAt: z.string().optional(),
  /** The XP the claim paid; absent when the task was paid under the old flat rule. */
  xp: z.number().optional(),
});

export const SLOTS = ["quick", "value", "old"] as const;
export type Slot = (typeof SLOTS)[number];

const pickSchema = z.object({ slot: z.enum(SLOTS), project: z.string(), number: z.number().int() });

const todaySchema = z.object({
  date: z.string(),
  picks: z.array(pickSchema),
  swapsUsed: z.number().int().min(0),
  /** Bounties swapped out today, as "project:number": a swap never brings them back. */
  swappedOut: z.array(z.string()),
});

const fileSchema = z.object({
  version: z.literal(1),
  bounties: z.array(bountySchema),
  /** The last paid claim and its place in a row of quick claims. */
  combo: z.object({ lastAt: z.string(), step: z.number().int().min(0) }).nullable(),
  today: todaySchema.nullable(),
});

export type Rating = z.infer<typeof ratingSchema>;
export type Bounty = z.infer<typeof bountySchema>;
export type TodayPick = z.infer<typeof pickSchema>;
export type TodayPicks = z.infer<typeof todaySchema>;
export type BountyFile = z.infer<typeof fileSchema>;

export const emptyBounties = (): BountyFile => ({ version: 1, bounties: [], combo: null, today: null });

export const bountyKey = (project: string, number: number) => `${project}:${number}`;

export async function loadBounties(): Promise<BountyFile> {
  const raw = await readJson(FILE);
  return raw === null ? emptyBounties() : fileSchema.parse(raw);
}

export async function saveBounties(file: BountyFile): Promise<void> {
  await writeJsonAtomic(FILE, file);
}

export function sortBounties(list: Bounty[]): Bounty[] {
  return [...list].sort((a, b) => a.project.localeCompare(b.project) || a.number - b.number);
}

export function requireBounty(file: BountyFile, project: string, number: number): Bounty {
  const found = file.bounties.find((b) => b.project === project && b.number === number);
  if (!found) throw new RuleError("unknown_bounty", `No bounty ${number} in project "${project}". Run a sync first, and use bounty list for the numbers.`);
  return found;
}
