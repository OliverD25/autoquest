import { compressed, litShare } from "./tower-math.js";
import { makeRandom } from "./seed.js";

export const LAYER_SLOTS = 8;
export const MAX_CONTAINERS = LAYER_SLOTS * 2;
export const DECK_HEIGHT = 0.28;

/** One bridge deck at the start and one more every 5 levels. Above level 20 the count bends toward a ceiling. */
export function deckCount(level: number): number {
  if (level < 1) return 0;
  return 1 + Math.floor(compressed(Math.max(0, level)) / 5);
}

/** More containers with the level, up to two full layers. */
export function containerCount(level: number): number {
  return Math.min(MAX_CONTAINERS, Math.floor(compressed(Math.max(0, level)) / 1.5));
}

/** The second layer starts only when the first is full. Each layer is 4 columns of 2 rows. */
export function containerSlot(index: number): { layer: number; column: number; row: number } {
  const inLayer = index % LAYER_SLOTS;
  return { layer: Math.floor(index / LAYER_SLOTS), column: Math.floor(inLayer / 2), row: inLayer % 2 };
}

/** How many containers are coloured: the share of stage points met, with the tower's small floor. None when rusty. */
export function colouredCount(containers: number, pointsMet: number, pointsTotal: number, rusty: boolean): number {
  const share = litShare(pointsMet, pointsTotal, rusty);
  if (share <= 0 || containers <= 0) return 0;
  return Math.min(containers, Math.max(1, Math.round(containers * share)));
}

/** Which containers are coloured: spread over the load, the same for the same seed. */
export function colouredSet(containers: number, count: number, seed: number): Set<number> {
  const random = makeRandom(seed);
  const ranked = Array.from({ length: containers }, (_, index) => ({ index, rank: random() })).sort((a, b) => a.rank - b.rank);
  return new Set(ranked.slice(0, count).map((r) => r.index));
}

export function shipHeight(level: number, containers: number): number {
  const decks = 0.4 + deckCount(level) * DECK_HEIGHT + 0.3;
  const load = 0.4 + (containers > LAYER_SLOTS ? 0.5 : 0.25);
  return Math.max(decks, load);
}
