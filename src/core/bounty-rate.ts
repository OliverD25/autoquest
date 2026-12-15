import { z } from "zod";
import { bountyKey, requireBounty, type Bounty, type BountyFile, type Rating } from "./bounty-store.js";
import type { Change } from "./result.js";
import { RuleError } from "./result.js";

const bool = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());

export const ratingInput = {
  project: z.string().min(1).describe("project id"),
  number: z.coerce.number().int().positive().describe("the task number in the project's my-tasks file"),
  value: z.coerce.number().int().min(1).max(5).describe("value from 1 (small) to 5 (very high)"),
  minutes: z.coerce.number().int().positive().optional().describe("minutes the task takes (default: keep)"),
  reason: z.string().min(1).optional().describe("why this value, in plain words"),
  unlocks: z.string().min(1).optional().describe("what finishing the task opens up"),
  key: bool.optional().describe("true when other work waits for this task"),
  by: z.enum(["judge", "owner"]).default("owner").describe('who rates: "judge" (Claude) or "owner" (default)'),
};

export type RatingRequest = {
  project: string;
  number: number;
  value: number;
  minutes?: number;
  reason?: string;
  unlocks?: string;
  key?: boolean;
  by: "judge" | "owner";
};

const same = (a: Rating, b: Rating) =>
  a.value === b.value && a.minutes === b.minutes && a.reason === b.reason && a.unlocks === b.unlocks && a.key === b.key && a.by === b.by;

/** Checks one rating and returns the file with it. The owner overrules Claude: Claude never changes the owner's rating. */
export function planRating(file: BountyFile, input: RatingRequest, now: Date): { next: BountyFile; change: Change | null; bounty: Bounty } {
  const found = requireBounty(file, input.project, input.number);
  if (found.status === "claimed") throw new RuleError("bounty_claimed", `Bounty ${input.number} of "${input.project}" is already claimed; its XP is paid.`);
  if (input.by === "judge" && found.rating.by === "owner") {
    throw new RuleError("owner_rated", `The owner rated bounty ${input.number} of "${input.project}". Claude does not change the owner's rating.`);
  }
  const rating: Rating = {
    value: input.value,
    minutes: input.minutes ?? found.rating.minutes,
    reason: input.reason ?? `rated by the ${input.by}`,
    ...((input.unlocks ?? found.rating.unlocks) !== undefined ? { unlocks: input.unlocks ?? found.rating.unlocks } : {}),
    key: input.key ?? found.rating.key,
    by: input.by,
    at: now.toISOString(),
  };
  if (same(rating, found.rating)) return { next: file, change: null, bounty: found };
  const bounty = { ...found, rating };
  const key = bountyKey(found.project, found.number);
  return {
    next: { ...file, bounties: file.bounties.map((b) => (bountyKey(b.project, b.number) === key ? bounty : b)) },
    change: { entity: "bounty", id: key, field: "rating", from: { value: found.rating.value, by: found.rating.by }, to: { value: rating.value, by: rating.by } },
    bounty,
  };
}
