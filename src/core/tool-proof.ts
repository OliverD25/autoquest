import { stat } from "node:fs/promises";
import { readJson, writeJsonAtomic } from "./data-home.js";
import type { GameEvent } from "./events.js";
import { PathRefusedError, readTrackedFile, resolveTracked } from "./path-guard.js";
import { findFiles, hasWildcard } from "./tool-glob.js";
import { loadTools, type ProofRule, type ToolUse } from "./tool-store.js";
import type { TrackedProject } from "./tracked.js";

const FILE = "tool-proofs.json";
const MAX_BYTES = 1_000_000;

/** Where the text rule looks when it has no `in` glob. */
export const DEFAULT_TEXT_GLOBS = ["package.json", "README*", "CLAUDE.md", "docs/**/*.md", "src/**/*.{ts,tsx,js,mjs,py}", ".mcp.json"];

/** True when the rule matches inside the project. A refused path (outside the folder, untracked, no folder) is a plain "no". */
export async function ruleMatches(projectId: string, rule: ProofRule): Promise<boolean> {
  try {
    if (rule.kind === "file") {
      if (!hasWildcard(rule.glob)) return (await resolveTracked(projectId, rule.glob)) !== null;
      return (await findFiles(projectId, [rule.glob])).length > 0;
    }
    for (const path of await findFiles(projectId, rule.in === undefined ? DEFAULT_TEXT_GLOBS : [rule.in])) {
      const real = await resolveTracked(projectId, path);
      if (real === null || (await stat(real)).size > MAX_BYTES) continue;
      if ((await readTrackedFile(projectId, path))?.includes(rule.text)) return true;
    }
    return false;
  } catch (err) {
    if (err instanceof PathRefusedError) return false;
    throw err;
  }
}

type ProofRecord = { provenAt: string };
type ProofsFile = { version: 1; proofs: Record<string, ProofRecord> };

async function loadProofs(): Promise<ProofsFile> {
  const raw = (await readJson(FILE)) as ProofsFile | null;
  return raw ?? { version: 1, proofs: {} };
}

export type ToolUseView = { project?: string; name?: string; tracked: boolean; proven: boolean; lost: boolean; provenAt?: string };
export type ToolView = { id: string; name: string; home: string; level: number; uses: ToolUseView[] };

export type ToolCheck = {
  views: ToolView[];
  events: GameEvent[];
  /** Saves the first-proof times. */
  apply: () => Promise<void>;
};

const keyOf = (toolId: string, project: string) => `${toolId}|${project}`;

/** Runs every rule in every tracked using project. Writes nothing. A use stays proven once it was; `lost` says the rule no longer matches. */
export async function checkTools(projects: TrackedProject[], now: Date): Promise<ToolCheck> {
  const tools = (await loadTools()).tools;
  const saved = await loadProofs();
  const proofs: Record<string, ProofRecord> = { ...saved.proofs };
  const events: GameEvent[] = [];
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const views: ToolView[] = [];

  for (const tool of tools) {
    const uses: ToolUseView[] = [];
    for (const use of tool.uses) {
      const view: ToolUseView = { ...useIdentity(use), proven: false, lost: false };
      if (use.project !== undefined && use.tracked) {
        const key = keyOf(tool.id, use.project);
        const matches = await ruleMatches(use.project, tool.rule);
        const before = proofs[key];
        if (matches && before === undefined) {
          proofs[key] = { provenAt: now.toISOString() };
          events.push({
            id: `tool_use:${tool.id}:${use.project}`,
            projectId: tool.home,
            kind: "tool_use_proven",
            at: now.toISOString(),
            title: `Tool "${tool.name}" is used by ${names.get(use.project) ?? use.project}`,
            data: { tool: tool.id, usedBy: use.project },
          });
        }
        const record = proofs[key];
        if (record !== undefined) Object.assign(view, { proven: true, lost: !matches, provenAt: record.provenAt });
      }
      uses.push(view);
    }
    views.push({ id: tool.id, name: tool.name, home: tool.home, level: uses.filter((u) => u.proven).length, uses });
  }

  const changed = events.length > 0;
  return { views, events, apply: async () => void (changed && (await writeJsonAtomic(FILE, { version: 1, proofs }))) };
}

function useIdentity(use: ToolUse): Pick<ToolUseView, "project" | "name" | "tracked"> {
  return { ...(use.project === undefined ? {} : { project: use.project }), ...(use.name === undefined ? {} : { name: use.name }), tracked: use.tracked };
}
