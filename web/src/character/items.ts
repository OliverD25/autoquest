import { DESIGNED_LINES, MAX_TIER, TIER_LEVELS, tierForLevel } from "../../../src/core/looks.js";
import { itemRecord } from "../looks/store.js";
import { isToolLine, toolIdOf } from "../tools/lines.js";
import { placedTools } from "../tools/spots.js";
import type { Box } from "./figures.js";

export { MAX_TIER, TIER_LEVELS, tierForLevel };

/** Where an item stands: the corner of its 1.5 by 1.5 cell on the plate (x, y), in the figure's own frame. */
export const SPOT_SIZE = 1.5;
export const SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: -2.2, y: -2.2 },
  { x: 2.7, y: -2.2 },
  { x: -2.2, y: -0.25 },
  { x: 2.7, y: -0.25 },
  { x: -2.2, y: 1.9 },
  { x: 2.7, y: 1.9 },
];

/** The part of the plate under the figure's feet at its first levels (the arms and pauldrons reach a little past it, high up). The spots stay out of it. */
export const FIGURE_BASE = { x0: -0.7, x1: 2.7, y0: -1.0, y1: 1.6 };

/** The line level that earns a tier (1-based), or null when the line has no such tier. */
export const levelForTier = (tier: number): number | null => TIER_LEVELS[tier - 1] ?? null;

/** The spot of each line. A designed line always keeps its own; any other id takes the next free spot, in id order. */
export function assignSpots(ids: readonly string[]): Map<string, number> {
  const spots = new Map<string, number>();
  const used = new Set<number>();
  for (const id of ids) {
    const own = DESIGNED_LINES.indexOf(id);
    if (own >= 0) {
      spots.set(id, own);
      used.add(own);
    }
  }
  for (const id of [...ids].sort()) {
    if (spots.has(id)) continue;
    const free = SPOTS.findIndex((_, i) => !used.has(i));
    if (free < 0) break;
    spots.set(id, free);
    used.add(free);
  }
  return spots;
}

/** The name of an earned tier; empty when this page has no record of it. */
export function itemName(lineId: string, tier: number): string {
  return itemRecord(lineId, tier)?.name ?? "";
}

/** The blocks of one item tier in its own frame, before it is moved to a spot. */
export const itemLocalBoxes = (lineId: string, tier: number): Box[] => itemRecord(lineId, Math.min(tier, MAX_TIER))?.boxes ?? [];

/** The blocks of one item tier, moved to its spot. */
export function itemBoxes(lineId: string, tier: number, spot: number): Box[] {
  const at = SPOTS[spot];
  return at ? itemLocalBoxes(lineId, tier).map((b) => ({ ...b, x: b.x + at.x, y: b.y + at.y })) : [];
}

/**
 * Every revealed item of a character, ready to draw: one item per habit line, at the tier that line has revealed. Tool lines
 * (see tools/lines.ts) bring their modules, at the level each has revealed; `level` only decides which tools get a place.
 */
export function placedItems(lines: ReadonlyArray<{ id: string; level?: number }>, tiers: Readonly<Record<string, number>>): Box[] {
  const tools = lines.filter((l) => isToolLine(l.id));
  const habits = lines.filter((l) => !isToolLine(l.id));
  const spots = assignSpots(habits.map((l) => l.id));
  const modules = placedTools(
    tools.map((l) => ({ id: toolIdOf(l.id), level: l.level ?? 0 })),
    Object.fromEntries(tools.map((l) => [toolIdOf(l.id), tiers[l.id] ?? 0])),
  );
  return [...habitItems(habits, tiers, spots), ...modules];
}

function habitItems(lines: ReadonlyArray<{ id: string }>, tiers: Readonly<Record<string, number>>, spots: Map<string, number>): Box[] {
  return lines.flatMap((line) => {
    const tier = tiers[line.id] ?? 0;
    const spot = spots.get(line.id);
    return tier > 0 && spot !== undefined ? itemBoxes(line.id, tier, spot) : [];
  });
}
