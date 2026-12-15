import { TOOL_MAX_LEVEL } from "../../../src/core/looks.js";
import type { ItemLine } from "../character/items-state.js";
import type { GameState } from "../types.js";

/**
 * A tool takes part in the reveal like an item line. Its line id carries a prefix, so it never meets the id of a habit line,
 * and the "tier" it reveals is its level (at most TOOL_MAX_LEVEL: a higher level shows the last look).
 */
const PREFIX = "tool:";

export const toolLineId = (id: string): string => `${PREFIX}${id}`;
export const isToolLine = (lineId: string): boolean => lineId.startsWith(PREFIX);
export const toolIdOf = (lineId: string): string => lineId.slice(PREFIX.length);

/** The look level a tool has earned. */
export const earnedToolLevel = (level: number): number => Math.max(0, Math.min(Math.floor(level) || 0, TOOL_MAX_LEVEL));

export const toolLinesOf = (state: Pick<GameState, "tools">): ItemLine[] => (state.tools ?? []).map((t) => ({ id: toolLineId(t.id), name: t.name, level: t.level }));
