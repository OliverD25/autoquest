export type Change = {
  entity: string;
  id: string;
  field: string;
  from: unknown;
  to: unknown;
};

export type SuccessResult = {
  ok: true;
  action: string;
  dry_run: boolean;
  changes: Change[];
  data: unknown;
  audit_id: string | null;
  exception_id: string | null;
};

export type FailureResult = {
  ok: false;
  action: string;
  error: { code: string; message: string };
};

export type ActionResult = SuccessResult | FailureResult;

export const EXIT_DONE = 0;
export const EXIT_FAILED = 1;
export const EXIT_REFUSED = 2;

export class RuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "RuleError";
  }
}

/** A failure with its own code that is not a rule refusal, for example a program that did not start. */
export class ActionFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ActionFailure";
  }
}

export function formatHuman(result: ActionResult): string {
  if (!result.ok) {
    return `${result.action} failed: ${result.error.code}: ${result.error.message}`;
  }
  const lines = [`${result.action} done${result.dry_run ? " (dry run, nothing saved)" : ""}`];
  for (const c of result.changes) {
    lines.push(`  ${c.entity} ${c.id}: ${c.field} ${JSON.stringify(c.from)} -> ${JSON.stringify(c.to)}`);
  }
  if (result.data !== null && result.data !== undefined) {
    lines.push(JSON.stringify(result.data, null, 2));
  }
  return lines.join("\n");
}
