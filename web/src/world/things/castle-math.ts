import { compressed } from "./tower-math.js";

export const KEEP_FROM = 8;
export const MAX_TOWERS = 4;
export const TOWER_FLOOR = 0.45;
export const ROOF_HEIGHT = 0.55;

/** Level 1-7 is a tent, from level 8 a keep. */
export function hasKeep(level: number): boolean {
  return level >= KEEP_FROM;
}

export function tentHeight(level: number): number {
  return 0.8 + 0.03 * Math.min(level, KEEP_FROM);
}

export function keepHeight(level: number): number {
  return 0.9 + 0.08 * compressed(Math.max(1, level));
}

/** One corner tower at the start and one more every 4 levels, up to four. */
export function towerCount(level: number): number {
  if (level < 1) return 0;
  return Math.min(MAX_TOWERS, 1 + Math.floor(Math.max(0, level) / 4));
}

export function towerHeight(level: number): number {
  return 0.7 + 0.05 * compressed(Math.max(1, level));
}

export function wallHeight(level: number): number {
  return 0.35 + 0.02 * compressed(Math.max(1, level));
}

/** Towers that fly a flag: the share of stage points met, none when rusty or when no point is met. */
export function flagCount(towers: number, pointsMet: number, pointsTotal: number, rusty: boolean): number {
  if (rusty || pointsMet <= 0 || pointsTotal <= 0) return 0;
  return Math.min(towers, Math.max(1, Math.round((towers * Math.min(pointsMet, pointsTotal)) / pointsTotal)));
}

/** Top of the roofs, without flags. */
export function castleHeight(level: number): number {
  const centre = hasKeep(level) ? keepHeight(level) + 0.6 : tentHeight(level);
  return Math.max(centre, towerHeight(level) + ROOF_HEIGHT);
}
