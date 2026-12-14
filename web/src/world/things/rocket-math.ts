import { compressed, litShare } from "./tower-math.js";

export const STAGE_HEIGHT = 0.75;
export const MAX_STAGES = 8;
const PUFFS = 4;

/** One stage at the start and one more every 4 levels. Above level 20 the count bends toward a ceiling. */
export function stageCount(level: number): number {
  if (level < 1) return 0;
  return Math.min(MAX_STAGES, 1 + Math.floor(compressed(Math.max(0, level)) / 4));
}

/** The launch tower gets higher with every level and compresses the same way as the tower. */
export const FIRST_SEGMENT = 0.6;

export function launchTowerHeight(level: number): number {
  if (level < 1) return FIRST_SEGMENT;
  return 0.8 + 0.2 * compressed(Math.max(1, level));
}

export function rocketHeight(level: number): number {
  if (level < 1) return 0;
  return stageCount(level) * STAGE_HEIGHT + 0.8;
}

/** How many of the launch tower's lights are lit: the stage points met, with the same small floor as tower windows. None when rusty. */
export function litLights(total: number, pointsMet: number, pointsTotal: number, rusty: boolean): number {
  const share = litShare(pointsMet, pointsTotal, rusty);
  if (share <= 0 || total <= 0) return 0;
  return Math.min(total, Math.max(1, Math.round(total * share)));
}

/** Where steam puff `index` is in its loop, 0 to 1. The puffs are spread evenly over the loop. */
export function puffPhase(timeSeconds: number, index: number): number {
  return (((timeSeconds * 0.5 + index / PUFFS) % 1) + 1) % 1;
}

export { PUFFS };
