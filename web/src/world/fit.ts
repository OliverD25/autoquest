import { compressed } from "./things/tower-math.js";
import { FOOTPRINT } from "./layout.js";

const MAX_WIDEN = 1.8;
const MAX_STRETCH = 4;
const MIN_STRETCH = 0.5;

/**
 * The height every kind aims for at a level, before its own share: close to linear up to level 20, bending above it.
 * A level 0 form is a little smaller than level 1, and level 1 is still clearly visible.
 */
export function targetHeight(level: number): number {
  const started = level >= 1;
  return (1.5 + 0.5 * compressed(Math.max(1, level))) * (started ? 1 : 0.8);
}

export type Fit = { across: number; up: number };

/**
 * Scale that fits a built thing to its slot: its width reaches its share of the footprint and its height follows the level,
 * so more level always means a taller thing and things of the same level look about as big whatever they are.
 * Low kinds (ship, castle) take a share of the height.
 */
export function fitScale(level: number, width: number, height: number, share = 1, widthShare = 1): Fit {
  const across = Math.min(MAX_WIDEN, (FOOTPRINT * widthShare) / Math.max(0.1, width));
  const wanted = (targetHeight(level) * share) / Math.max(0.1, height);
  return { across, up: Math.max(MIN_STRETCH, Math.min(MAX_STRETCH, wanted)) };
}
