import { z } from "zod";
import type { ProofRule } from "./tool-store.js";

/** A glob must stay inside the using project: no absolute path, no `..`. The path guard checks again when it is read. */
export function globProblem(glob: string): string | null {
  const g = glob.replaceAll("\\", "/");
  if (g.startsWith("/") || /^[a-zA-Z]:/.test(g)) return "A glob must be relative to the project folder.";
  if (g.split("/").includes("..")) return 'A glob must not contain "..".';
  return null;
}

export const ruleFields = {
  ruleFile: z.string().min(1).optional().describe("proof rule: this file or glob must exist in the using project, for example docs/shared.md"),
  ruleText: z.string().min(1).optional().describe("proof rule: this text must occur in a file of the using project"),
  ruleIn: z.string().min(1).optional().describe("with --rule-text: only search files matching this glob"),
};

type RuleInput = { ruleFile?: string | undefined; ruleText?: string | undefined; ruleIn?: string | undefined };

/** The first problem with the rule options, or null. `required`: one of the two rules must be given. */
export function ruleInputProblem(input: RuleInput, required: boolean): string | null {
  const given = (input.ruleFile !== undefined ? 1 : 0) + (input.ruleText !== undefined ? 1 : 0);
  if (given > 1) return "Give either --rule-file or --rule-text, not both.";
  if (given === 0) return input.ruleIn !== undefined ? "--rule-in needs --rule-text." : required ? "Give --rule-file or --rule-text." : null;
  if (input.ruleIn !== undefined && input.ruleText === undefined) return "--rule-in needs --rule-text.";
  const glob = input.ruleFile ?? input.ruleIn;
  return glob === undefined ? null : globProblem(glob);
}

export function ruleOf(input: RuleInput): ProofRule | null {
  if (input.ruleFile !== undefined) return { kind: "file", glob: input.ruleFile };
  if (input.ruleText !== undefined) return { kind: "text", text: input.ruleText, ...(input.ruleIn === undefined ? {} : { in: input.ruleIn }) };
  return null;
}

export const describeRule = (rule: ProofRule): string =>
  rule.kind === "file" ? `file ${rule.glob}` : `text "${rule.text}"${rule.in ? ` in ${rule.in}` : ""}`;
