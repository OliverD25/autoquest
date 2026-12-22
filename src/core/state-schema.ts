import { z } from "zod";
import { figureId } from "./character.js";
import { growsId } from "./world.js";

const effect = z.object({ id: z.string(), label: z.string(), detail: z.string() });

/** How a win on a code project is backed. Absent for other work. A note is a win with no link: 0 XP unless the judge rewards it. */
const proofFields = {
  proof: z.enum(["link", "word"]).optional(),
  link: z.string().optional(),
  note: z.boolean().optional(),
};

const stateTask = z.object({
  id: z.string(),
  title: z.string(),
  group: z.string(),
  projectId: z.string().nullable(),
  due: z.string().nullable(),
  minutes: z.number().nullable(),
  xp: z.number().nullable(),
  ...proofFields,
});

const stageView = z.object({
  id: z.string(),
  name: z.string(),
  goal: z.string(),
  pointsMet: z.number(),
  pointsTotal: z.number(),
});

const bountyView = z.object({
  projectId: z.string(),
  projectName: z.string(),
  number: z.number(),
  title: z.string(),
  kind: z.string(),
  state: z.string(),
  status: z.enum(["open", "dropped", "claimed"]),
  waiting: z.boolean(),
  waitText: z.string().nullable(),
  added: z.string().nullable(),
  ageDays: z.number(),
  value: z.number(),
  minutes: z.number(),
  reason: z.string(),
  unlocks: z.string().nullable(),
  key: z.boolean(),
  by: z.enum(["rule", "judge", "owner"]),
  reward: z.number(),
  base: z.number(),
  steps: z.string(),
  why: z.string(),
  doneWhen: z.string(),
  claimedAt: z.string().nullable(),
  xp: z.number().nullable(),
});

const bountiesBlock = z.object({
  open: z.array(bountyView),
  waiting: z.array(bountyView),
  claimedRecent: z.array(bountyView),
  today: z.object({
    date: z.string(),
    picks: z.array(bountyView.extend({ slot: z.enum(["quick", "value", "old"]), done: z.boolean() })),
    swapsLeft: z.number(),
    done: z.boolean(),
  }),
  totals: z.object({ open: z.number(), waiting: z.number(), xpOpen: z.number() }),
});

export const stateSchema = z.object({
  schemaVersion: z.literal(1),
  asOf: z.string(),
  player: z.object({
    level: z.number(),
    xp: z.number(),
    xpIntoLevel: z.number(),
    xpForNext: z.number(),
    streakDays: z.number(),
    /** Optional, as the other XP-over-time fields: a state file from before the dashboard still loads. */
    xpToday: z.number().optional(),
    xp7d: z.number().optional(),
    effects: z.array(effect),
  }),
  /** The last 14 local days, oldest first; a day with nothing has 0. */
  xpByDay: z.array(z.object({ date: z.string(), xp: z.number() })).optional(),
  groups: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      grows: growsId,
      level: z.number(),
      xp: z.number(),
      momentum: z.number(),
      idleDays: z.number().nullable(),
      projectCount: z.number(),
      openTasks: z.number(),
    }),
  ),
  projects: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      group: z.string(),
      kind: z.enum(["code", "plain"]),
      grows: growsId,
      growsFrom: z.enum(["project", "group"]),
      level: z.number(),
      xp: z.number(),
      momentum: z.number(),
      /** XP of the 7 days that end today, and of the 7 days before them. */
      xp7d: z.number().optional(),
      xpPrev7d: z.number().optional(),
      idleDays: z.number().nullable(),
      effects: z.array(effect),
      stats: z.object({ build: z.number(), plan: z.number(), ship: z.number(), tend: z.number() }).nullable(),
      currentStage: stageView.nullable(),
      currentStages: z.array(stageView),
      nextStep: z.object({ text: z.string(), reason: z.string() }).nullable(),
      links: z.object({
        roadmapBoard: z.string().optional(),
        notionDesk: z.string().optional(),
        chat: z.string().optional(),
        repo: z.string().optional(),
      }),
      lastEvent: z.object({ title: z.string(), at: z.string() }).nullable(),
      /** Optional: a state file from before stage 9 still loads. */
      priority: z.boolean().optional(),
      prioritySince: z.string().optional(),
      ownerTasksOpen: z.number().optional(),
      deskClear: z.boolean().optional(),
    }),
  ),
  priorityProjects: z.array(z.string()).optional(),
  bounties: bountiesBlock.optional(),
  tasks: z.object({ now: z.array(stateTask), next: z.array(stateTask), doneToday: z.array(stateTask) }),
  bosses: z.array(
    z.object({
      projectId: z.string(),
      planId: z.string(),
      name: z.string(),
      goal: z.string(),
      pointsMet: z.number(),
      pointsTotal: z.number(),
      tasksDone: z.number(),
      tasksTotal: z.number(),
    }),
  ),
  log: z.array(
    z.object({
      at: z.string(),
      projectId: z.string().nullable(),
      title: z.string(),
      xp: z.number(),
      questName: z.string().optional(),
      ...proofFields,
      /** "judge" when a note earned its XP from the judge. */
      rewarded: z.literal("judge").optional(),
    }),
  ),
  /** Optional: a state file from before the character still loads. */
  character: z
    .object({
      figure: figureId,
      chosen: z.boolean(),
      level: z.number(),
      lines: z.array(z.object({ id: z.string(), name: z.string(), source: z.enum(["stat", "group"]), level: z.number() })),
    })
    .optional(),
  tools: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        home: z.string(),
        level: z.number(),
        uses: z.array(
          z.object({
            project: z.string().optional(),
            name: z.string().optional(),
            tracked: z.boolean(),
            proven: z.boolean(),
            lost: z.boolean(),
            provenAt: z.string().optional(),
          }),
        ),
      }),
    )
    .optional(),
  judge: z.object({ lastDay: z.string(), recap: z.string(), bonus: z.number() }).optional(),
  recaps: z.array(z.object({ day: z.string(), recap: z.string(), bonus: z.number() })).optional(),
});

export type GameState = z.infer<typeof stateSchema>;

export function stateJsonSchemaText(): string {
  return `${JSON.stringify(z.toJSONSchema(stateSchema), null, 2)}\n`;
}
