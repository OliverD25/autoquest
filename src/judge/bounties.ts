import { z } from "zod";
import type { Outcome } from "../core/action.js";
import { planRating } from "../core/bounty-rate.js";
import { loadBounties, saveBounties } from "../core/bounty-store.js";
import { RuleError } from "../core/result.js";
import { loadSnapshot } from "../core/snapshot-store.js";
import type { TrackedProject } from "../core/tracked.js";

export const bountyRatingsSchema = z.array(
  z.object({
    project: z.string().min(1),
    number: z.number().int().positive(),
    value: z.number().int().min(1).max(5),
    minutes: z.number().int().positive(),
    reason: z.string().min(1),
    unlocks: z.string().min(1).optional(),
    key: z.boolean().optional(),
  }),
);

export type BountyRatings = z.infer<typeof bountyRatingsSchema>;

/** Open bounties that only the rule has rated yet, for the judge to rate. */
export async function unratedBounties(projects: TrackedProject[]) {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const stageNames = new Map<string, string | null>();
  for (const p of projects) {
    const roadmap = p.kind === "code" ? (await loadSnapshot(p.id))?.roadmap : null;
    const id = roadmap?.currentStageIds[0];
    stageNames.set(p.id, roadmap?.stages.find((s) => s.id === id)?.name ?? null);
  }
  return (await loadBounties()).bounties
    .filter((b) => b.status === "open" && b.rating.by === "rule" && byId.has(b.project))
    .map((b) => ({
      project: b.project,
      projectName: byId.get(b.project)!.name,
      stage: stageNames.get(b.project) ?? null,
      number: b.number,
      title: b.title,
      why: b.why,
      kind: b.kind,
      state: b.state,
      ruleValue: b.rating.value,
    }));
}

/**
 * Adds the judge's bounty ratings to a judge outcome. A rating of a task that does not exist refuses the answer;
 * a task the owner rated or that is already claimed is skipped, because the owner may overrule Claude.
 */
export async function withBountyRatings(outcome: Outcome, ratings: BountyRatings, now: Date): Promise<Outcome> {
  if (ratings.length === 0) return outcome;
  let file = await loadBounties();
  const changes = [...outcome.changes];
  const skipped: Array<{ project: string; number: number; reason: string }> = [];
  for (const r of ratings) {
    try {
      const planned = planRating(file, { ...r, by: "judge" }, now);
      file = planned.next;
      if (planned.change) changes.push(planned.change);
    } catch (err) {
      if (err instanceof RuleError && (err.code === "owner_rated" || err.code === "bounty_claimed")) skipped.push({ project: r.project, number: r.number, reason: err.message });
      else throw err;
    }
  }
  const rated = changes.length - outcome.changes.length;
  return {
    changes,
    data: { ...(outcome.data as object), bountyRatings: rated, bountyRatingsSkipped: skipped },
    commit: async () => {
      await outcome.commit?.();
      if (rated > 0) await saveBounties(file);
    },
  };
}
