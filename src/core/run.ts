import { ZodError } from "zod";
import { appendAudit } from "./audit.js";
import { withDataLock } from "./lock.js";
import { ensureRulesFile } from "./rules.js";
import type { ActionEntry } from "./action.js";
import {
  EXIT_DONE,
  EXIT_FAILED,
  EXIT_REFUSED,
  ActionFailure,
  RuleError,
  type ActionResult,
  type SuccessResult,
} from "./result.js";

export async function runAction(
  entry: ActionEntry,
  rawInput: unknown,
  options: { dryRun: boolean; door: string; now?: Date },
): Promise<{ result: ActionResult; exitCode: number }> {
  const now = options.now ?? new Date();
  const dryRun = entry.changesData && options.dryRun;
  const slow = entry.slow === true && !dryRun;
  if (entry.changesData && !dryRun && !slow) {
    return withDataLock(async () => {
      await ensureRulesFile(now);
      return execute(entry, rawInput, options, now, dryRun, false);
    });
  }
  return execute(entry, rawInput, options, now, dryRun, slow);
}

async function execute(
  entry: ActionEntry,
  rawInput: unknown,
  options: { door: string },
  now: Date,
  dryRun: boolean,
  slow: boolean,
): Promise<{ result: ActionResult; exitCode: number }> {
  try {
    const input = entry.input.parse(rawInput);
    const outcome = await entry.handler(input, { now, dryRun });
    const finish = async (): Promise<SuccessResult> => {
      if (slow) await ensureRulesFile(now);
      if (!dryRun) await outcome.commit?.();
      const result: SuccessResult = {
        ok: true,
        action: entry.name,
        dry_run: dryRun,
        changes: outcome.changes,
        data: outcome.data ?? {},
        audit_id: null,
        exception_id: null,
      };
      if (entry.changesData && !dryRun) {
        result.audit_id = await appendAudit(
          {
            door: options.door,
            action: entry.name,
            inputs: input,
            changes: entry.auditSummary ? entry.auditSummary(result) : result.changes,
          },
          now,
        );
      }
      return result;
    };
    // A slow action runs its handler without the lock; only saving and the audit line are locked.
    const result = slow ? await withDataLock(finish) : await finish();
    return { exitCode: EXIT_DONE, result };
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
  if (err instanceof ActionFailure) {
    return { exitCode: EXIT_FAILED, result: { ok: false, action, error: { code: err.code, message: err.message } } };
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
