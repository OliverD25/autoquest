import type { z } from "zod";
import type { Change, SuccessResult } from "./result.js";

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
  /** True when the runner will not save: the handler must not start slow or outside work. */
  dryRun: boolean;
};

export type ActionEntry = {
  name: string;
  description: string;
  input: z.ZodObject;
  risk: Risk;
  changesData: boolean;
  /** The handler takes long (it starts a program): the runner holds the data lock only while saving. */
  slow?: boolean;
  /** Makes this the command that runs when its group is named alone, for example `autoquest sync`. */
  isDefault?: boolean;
  /** CLI words when they differ from the name, for example "describe" for app.describe. */
  cliPath?: string;
  /** An input field that the CLI also takes as an optional argument after the command. */
  positional?: string;
  /** What the audit line stores in place of the full changes list. */
  auditSummary?: (result: SuccessResult) => unknown;
  /** Text for a person at a terminal, used instead of the generic dump. `--json` is never changed. */
  human?: (result: SuccessResult) => string;
  handler: (input: unknown, ctx: ActionContext) => Promise<Outcome>;
};

export function defineAction<S extends z.ZodObject>(def: {
  name: string;
  description: string;
  input: S;
  risk: Risk;
  changesData: boolean;
  slow?: boolean;
  isDefault?: boolean;
  cliPath?: string;
  positional?: string;
  auditSummary?: (result: SuccessResult) => unknown;
  human?: (result: SuccessResult) => string;
  handler: (input: z.infer<S>, ctx: ActionContext) => Promise<Outcome> | Outcome;
}): ActionEntry {
  return {
    ...def,
    handler: async (input, ctx) => def.handler(input as z.infer<S>, ctx),
  };
}
