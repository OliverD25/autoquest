import type { z } from "zod";
import type { Change } from "./result.js";

export type Risk = "low" | "medium" | "high";

export type Outcome = {
  changes: Change[];
  data?: unknown;
  /** Saves the change. Skipped by the runner on a dry run. */
  commit?: () => Promise<void> | void;
};

export type ActionContext = {
  /** The current time. Actions never read the clock themselves, so tests can fix it. */
  now: Date;
};

export type ActionEntry = {
  name: string;
  description: string;
  input: z.ZodObject;
  risk: Risk;
  changesData: boolean;
  /** Makes this the command that runs when its group is named alone, for example `autoquest sync`. */
  isDefault?: boolean;
  handler: (input: unknown, ctx: ActionContext) => Promise<Outcome>;
};

export function defineAction<S extends z.ZodObject>(def: {
  name: string;
  description: string;
  input: S;
  risk: Risk;
  changesData: boolean;
  isDefault?: boolean;
  handler: (input: z.infer<S>, ctx: ActionContext) => Promise<Outcome> | Outcome;
}): ActionEntry {
  return {
    ...def,
    handler: async (input, ctx) => def.handler(input as z.infer<S>, ctx),
  };
}
