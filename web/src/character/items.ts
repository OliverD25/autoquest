import type { Box } from "./figures.js";
import { DESIGNED_LINES, itemTiers } from "./secret/items/index.js";

/** The line level each tier is earned at. */
export const TIER_LEVELS: readonly number[] = [1, 2, 4, 6, 9, 12, 16, 20];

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

/** The highest tier a line level has earned: 0 below the first level. */
export function tierForLevel(level: number): number {
  const n = Math.floor(level) || 0;
  return TIER_LEVELS.filter((at) => n >= at).length;
}

/** The line level that earns a tier (1-based), or null when the line has no such tier. */
export const levelForTier = (tier: number): number | null => TIER_LEVELS[tier - 1] ?? null;

export const MAX_TIER = TIER_LEVELS.length;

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

export function itemName(lineId: string, tier: number): string {
  return itemTiers(lineId)[tier - 1]?.name ?? "";
}

/** The blocks of one item tier in its own frame, before it is moved to a spot. */
export const itemLocalBoxes = (lineId: string, tier: number): Box[] => itemTiers(lineId)[Math.min(tier, MAX_TIER) - 1]?.boxes ?? [];

/** The blocks of one item tier, moved to its spot. */
export function itemBoxes(lineId: string, tier: number, spot: number): Box[] {
  const at = SPOTS[spot];
  return at ? itemLocalBoxes(lineId, tier).map((b) => ({ ...b, x: b.x + at.x, y: b.y + at.y })) : [];
}

/** Every revealed item of a character, ready to draw: one item per line, at the tier that line has revealed. */
export function placedItems(lines: ReadonlyArray<{ id: string }>, tiers: Readonly<Record<string, number>>): Box[] {
  const spots = assignSpots(lines.map((l) => l.id));
  return lines.flatMap((line) => {
    const tier = tiers[line.id] ?? 0;
    const spot = spots.get(line.id);
    return tier > 0 && spot !== undefined ? itemBoxes(line.id, tier, spot) : [];
  });
}
