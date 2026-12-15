import { FIGURE_IDS, type FigureId } from "./character.js";

/** Figure levels 1 to 3 were approved on the design board and are drawn by public code; later levels come from the sealed pack. */
export const APPROVED_MAX = 3;
/** The highest figure level that has a look. A higher character level shows the last one. */
export const DESIGNED_MAX = 40;

/** The line level each item tier is earned at. */
export const TIER_LEVELS: readonly number[] = [1, 2, 4, 6, 9, 12, 16, 20];
export const MAX_TIER = TIER_LEVELS.length;

/** The item lines that have a design of their own, in the order of their spots. Any other line uses the default one. */
export const DESIGNED_LINES: readonly string[] = ["build", "ship", "plan", "tend", "health", "life"];
export const DEFAULT_LINE = "other";

/** The highest tool level that has its own look. A tool above it shows that last look. Tool levels 0 and 1 are drawn by public code; 2 and up come from the sealed pack. */
export const TOOL_MAX_LEVEL = 8;

/** Project levels at which a growing thing gets a hidden extra. Only the levels are public; what an extra is stays secret. */
export const EXTRA_LEVELS = [5, 10, 15, 20, 25, 30, 40, 50] as const;

/** The highest tier a line level has earned: 0 below the first level. */
export function tierForLevel(level: number): number {
  const n = Math.floor(level) || 0;
  return TIER_LEVELS.filter((at) => n >= at).length;
}

/** The pack line an item line draws from. */
export const lineKey = (lineId: string): string => (DESIGNED_LINES.includes(lineId) ? lineId : DEFAULT_LINE);

/** Record ids say only where a look belongs, never what it is. */
export const figureRecordId = (figure: string, level: number): string => `figure:${figure}:${level}`;
export const itemRecordId = (line: string, tier: number): string => `item:${line}:${tier}`;
export const extraRecordId = (kind: string, level: number): string => `extra:${kind}:${level}`;
/** One look per tool level, shared by every tool: the tool's own colour is applied on the screen. */
export const toolRecordId = (level: number): string => `tool:${level}`;

const RECORD_ID = /^(figure|item|extra):([a-z][a-z0-9-]*):([1-9][0-9]*)$/;
const TOOL_RECORD_ID = /^tool:([1-9][0-9]*)$/;

export type RecordRef = { family: "figure" | "item" | "extra"; owner: string; level: number } | { family: "tool"; owner: ""; level: number };

export function parseRecordId(id: string): RecordRef | null {
  const t = TOOL_RECORD_ID.exec(id);
  if (t) return { family: "tool", owner: "", level: Number(t[1]) };
  const m = RECORD_ID.exec(id);
  return m ? { family: m[1] as "figure" | "item" | "extra", owner: m[2]!, level: Number(m[3]) } : null;
}

/** The parts of the game state that decide what is earned. Read loosely, so an older state file still works. */
export type EarnedInput = {
  player?: { level?: unknown };
  character?: { level?: unknown; lines?: Array<{ id?: unknown; level?: unknown }> };
  projects?: Array<{ grows?: unknown; level?: unknown }>;
  tools?: Array<{ level?: unknown }>;
};

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : 0);

/**
 * Every record id the state has earned: each figure up to the character level (so a change of figure needs nothing new),
 * each line's items up to its tier, each kind's extras up to the highest project level of that kind, and the tool looks
 * up to the level of each tool (never above TOOL_MAX_LEVEL).
 */
export function earnedRecordIds(state: EarnedInput): Set<string> {
  const ids = new Set<string>();
  const level = Math.min(num(state.character?.level ?? state.player?.level), DESIGNED_MAX);
  for (const figure of FIGURE_IDS as readonly FigureId[]) {
    for (let n = APPROVED_MAX + 1; n <= level; n++) ids.add(figureRecordId(figure, n));
  }
  for (const line of state.character?.lines ?? []) {
    if (typeof line.id !== "string") continue;
    const tier = tierForLevel(num(line.level));
    for (let t = 1; t <= tier; t++) ids.add(itemRecordId(lineKey(line.id), t));
  }
  for (const project of state.projects ?? []) {
    if (typeof project.grows !== "string") continue;
    for (const at of EXTRA_LEVELS) if (at <= num(project.level)) ids.add(extraRecordId(project.grows, at));
  }
  for (const tool of state.tools ?? []) {
    for (let n = 2; n <= Math.min(num(tool.level), TOOL_MAX_LEVEL); n++) ids.add(toolRecordId(n));
  }
  return ids;
}

/** Which levels have a record, per family and owner: numbers only, so the screen can say when the next look comes. */
export type LookLevels = { figure: Record<string, number[]>; item: Record<string, number[]>; extra: Record<string, number[]>; tool: number[] };

export function levelsOf(ids: Iterable<string>): LookLevels {
  const out: LookLevels = { figure: {}, item: {}, extra: {}, tool: [] };
  for (const id of ids) {
    const ref = parseRecordId(id);
    if (!ref) continue;
    if (ref.family === "tool") out.tool.push(ref.level);
    else (out[ref.family][ref.owner] ??= []).push(ref.level);
  }
  out.tool.sort((a, b) => a - b);
  for (const family of [out.figure, out.item, out.extra]) for (const list of Object.values(family)) list.sort((a, b) => a - b);
  return out;
}

/** What GET /api/looks answers. */
export type LooksResponse = { levels: LookLevels; records: Record<string, unknown> };
