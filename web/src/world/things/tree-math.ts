import { BEACON_MOMENTUM, compressed } from "./tower-math.js";

export const RING_STEP = 0.5;
export const RING_HEIGHT = 1;
export const MAX_RINGS = 8;
export const MAX_FRUIT = 12;
const MAX_CROWN_RADIUS = 1.3;

/** The trunk only ever gets taller. */
export function trunkHeight(level: number): number {
  return 0.5 + 0.12 * compressed(Math.max(1, level));
}

/** One ring of branches at the start and one more every 4 levels. */
export function ringCount(level: number): number {
  if (level < 1) return 0;
  return Math.min(MAX_RINGS, 1 + Math.floor(Math.max(0, level) / 4));
}

/** Radius of the widest (lowest) ring: the crown gets wider with the level, up to the room the slot gives. */
export function crownRadius(level: number): number {
  return Math.min(MAX_CROWN_RADIUS, 0.55 + 0.03 * compressed(Math.max(1, level)));
}

/** Each ring above the first is narrower than the one below. */
export function ringRadius(widest: number, ring: number): number {
  return widest * Math.max(0.3, 1 - ring * 0.1);
}

export function fruitCount(pointsMet: number, rusty: boolean): number {
  return rusty ? 0 : Math.min(MAX_FRUIT, Math.max(0, Math.floor(pointsMet)));
}

export function swayOn(momentum: number, rusty: boolean): boolean {
  return !rusty && momentum >= BEACON_MOMENTUM;
}

/** Top of the crown above the ground. */
export const SPROUT_HEIGHT = 1.1;

export function treeHeight(level: number): number {
  if (level < 1) return SPROUT_HEIGHT;
  const base = trunkHeight(level) * 0.7;
  return base + (ringCount(level) - 1) * RING_STEP + RING_HEIGHT;
}
