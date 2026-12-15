import type { Box } from "../character/figures.js";
import { toolColour } from "./palette.js";
import { toolBoxes } from "./module.js";

/** Most tools drawn on the plate. A ninth tool is only in the list. */
export const MAX_SHOWN_TOOLS = 8;

/**
 * Where a tool module stands: the corner of its footprint (x, y) in the figure's own frame. The sides of the plate belong to
 * the habit items, so tools use the free middle bands: the front edge, the back edge, and a short row in front of the feet.
 */
export const TOOL_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: -0.55, y: 2.7 },
  { x: 0.5, y: 2.7 },
  { x: 1.55, y: 2.7 },
  { x: -0.55, y: -2.2 },
  { x: 0.5, y: -2.2 },
  { x: 1.55, y: -2.2 },
  { x: 0.0, y: 1.75 },
  { x: 1.2, y: 1.75 },
];

/** The room one module may use around its spot corner. The pitch between spots is 1.05 across and 0.95 deep. */
export const TOOL_ROOM = { x0: -0.15, x1: 0.85, y0: -0.15, y1: 0.75 };

export type ToolLine = { id: string; level: number };

/** The tools that get a place: the highest levels first, at most eight. Ties go to the id that sorts first. */
export function shownTools<T extends ToolLine>(tools: readonly T[]): T[] {
  return [...tools].sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1)).slice(0, MAX_SHOWN_TOOLS);
}

/** The spot of each shown tool, by id order, so a spot does not change when only a level does. */
export function assignToolSpots(ids: readonly string[]): Map<string, number> {
  return new Map([...ids].sort().map((id, i) => [id, i]));
}

/** The modules of the shown tools, ready to draw. `levels` is the level each tool has revealed on this page (a tool not in it shows as level 0). */
export function placedTools(tools: readonly ToolLine[], levels: Readonly<Record<string, number>>): Box[] {
  const shown = shownTools(tools);
  const spots = assignToolSpots(shown.map((t) => t.id));
  return shown.flatMap((tool) => {
    const at = TOOL_SPOTS[spots.get(tool.id) ?? -1];
    if (!at) return [];
    return toolBoxes(toolColour(tool.id), levels[tool.id] ?? 0).map((b) => ({ ...b, x: b.x + at.x, y: b.y + at.y }));
  });
}
