import type { z } from "zod";
import type { Change } from "./result.js";

export type Risk = "low" | "medium" | "high";

export type Outcome = {
  changes: Change[];
  data?: unknown;
  /** Saves the change. Skipped by the runner on a dry run. */
  commit?: () => Promise<void> | void;
};

export type ActionEntry = {
  name: string;
  description: string;
  input: z.ZodObject;
  risk: Risk;
  changesData: boolean;
  handler: (input: unknown) => Promise<Outcome>;
};

export function defineAction<S extends z.ZodObject>(def: {
  name: string;
  description: string;
  input: S;
  risk: Risk;
  changesData: boolean;
  handler: (input: z.infer<S>) => Promise<Outcome> | Outcome;
}): ActionEntry {
  return {
    ...def,
    handler: async (input) => def.handler(input as z.infer<S>),
  };
}
