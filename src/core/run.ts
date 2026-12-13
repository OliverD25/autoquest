import { ZodError } from "zod";
import type { ActionEntry } from "./action.js";
import {
  EXIT_DONE,
  EXIT_FAILED,
  EXIT_REFUSED,
  RuleError,
  type ActionResult,
} from "./result.js";

export async function runAction(
  entry: ActionEntry,
  rawInput: unknown,
  options: { dryRun: boolean; now?: Date },
): Promise<{ result: ActionResult; exitCode: number }> {
  const dryRun = entry.changesData && options.dryRun;
  try {
    const input = entry.input.parse(rawInput);
    const outcome = await entry.handler(input, { now: options.now ?? new Date() });
    if (!dryRun) await outcome.commit?.();
    return {
      exitCode: EXIT_DONE,
      result: {
        ok: true,
        action: entry.name,
        dry_run: dryRun,
        changes: outcome.changes,
        data: outcome.data ?? {},
        audit_id: null,
        exception_id: null,
      },
    };
  } catch (err) {
    return failure(entry.name, err);
  }
}

function failure(action: string, err: unknown): { result: ActionResult; exitCode: number } {
  if (err instanceof RuleError) {
    return {
      exitCode: EXIT_REFUSED,
      result: { ok: false, action, error: { code: err.code, message: err.message } },
    };
  }
  if (err instanceof ZodError) {
    const message = err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
    return {
      exitCode: EXIT_FAILED,
      result: { ok: false, action, error: { code: "invalid_input", message } },
    };
  }
  const message = err instanceof Error ? err.message : String(err);
  return {
    exitCode: EXIT_FAILED,
    result: { ok: false, action, error: { code: "internal_error", message } },
  };
}
