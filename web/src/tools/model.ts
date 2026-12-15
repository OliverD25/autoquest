import { TOOL_MAX_LEVEL } from "../../../src/core/looks.js";
import type { GameState } from "../types.js";
import { toolColour } from "./palette.js";
import { MAX_SHOWN_TOOLS } from "./spots.js";

export type UseKind = "proven" | "none" | "untracked" | "lost";
export type UseChip = { kind: UseKind; text: string };
export type ToolView = { id: string; name: string; level: number; colour: string; home: string; homeName: string; uses: UseChip[]; nextLook: boolean };

/** What the panel says when no tool is registered. */
export const NO_TOOLS_TEXT = "No shared tools yet. Tell the chat about a tool you reuse.";

const SUFFIX: Record<UseKind, string> = { proven: "proven", none: "no proof, no XP", untracked: "not tracked", lost: "proof lost" };

type StateTool = NonNullable<GameState["tools"]>[number];
type StateUse = StateTool["uses"][number];

const projectName = (state: GameState, id: string): string => state.projects.find((p) => p.id === id)?.name ?? id;

function useKind(use: StateUse): UseKind {
  if (!use.tracked) return "untracked";
  if (use.lost) return "lost";
  return use.proven ? "proven" : "none";
}

function useChip(state: GameState, use: StateUse): UseChip {
  const kind = useKind(use);
  const who = use.project !== undefined && use.tracked ? projectName(state, use.project) : (use.name ?? use.project ?? "?");
  return { kind, text: `${who} · ${SUFFIX[kind]}` };
}

/** Every tool of the state, the highest level first. */
export function toolViews(state: GameState): ToolView[] {
  const tools = (state.tools ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    level: t.level,
    colour: toolColour(t.id),
    home: t.home,
    homeName: projectName(state, t.home),
    uses: t.uses.map((u) => useChip(state, u)),
    nextLook: t.level >= 1 && t.level < TOOL_MAX_LEVEL,
  }));
  return tools.sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1));
}

/** The tools the list shows, and how many are left out ("+N more"). */
export function listedTools(views: readonly ToolView[]): { shown: ToolView[]; more: number } {
  return { shown: views.slice(0, MAX_SHOWN_TOOLS), more: Math.max(0, views.length - MAX_SHOWN_TOOLS) };
}

export type ToolLink = { tool: string; colour: string; from: string; to: string; lost: boolean };

/**
 * One line per proven use, from the project the tool was born in to the project that uses it. A use with no proof, or of a
 * project that is not tracked, has no line. A use whose proof is gone gets a line marked lost.
 */
export function toolLinks(state: GameState): ToolLink[] {
  const known = new Set(state.projects.map((p) => p.id));
  const links: ToolLink[] = [];
  for (const tool of state.tools ?? []) {
    if (!known.has(tool.home)) continue;
    for (const use of tool.uses) {
      if (!use.tracked || !use.proven || use.project === undefined || use.project === tool.home || !known.has(use.project)) continue;
      links.push({ tool: tool.id, colour: toolColour(tool.id), from: tool.home, to: use.project, lost: use.lost });
    }
  }
  return links;
}

/** The two lines of a project's side card in the World; each is left out when it would be empty. */
export function projectToolLines(state: GameState, projectId: string): string[] {
  const born = (state.tools ?? []).filter((t) => t.home === projectId).map((t) => `${t.name} LVL ${t.level}`);
  const uses = (state.tools ?? []).filter((t) => t.uses.some((u) => u.tracked && u.proven && !u.lost && u.project === projectId)).map((t) => t.name);
  return [born.length > 0 ? `Tools born here: ${born.join(", ")}` : "", uses.length > 0 ? `Uses tools: ${uses.join(", ")}` : ""].filter((l) => l !== "");
}
