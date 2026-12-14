import { compressed } from "./things/tower-math.js";
import { FOOTPRINT } from "./layout.js";

const MAX_WIDEN = 1.8;
const MAX_STRETCH = 3;
const MIN_STRETCH = 0.8;
const STRETCH_PER_WIDTH = 1.6;

/** The height every kind aims for at a level, before its own share. A level 0 form is a little smaller than level 1. */
export function targetHeight(level: number): number {
  const started = level >= 1;
  return (2 + 0.38 * compressed(Math.max(1, level))) * (started ? 1 : 0.8);
}

export type Fit = { across: number; up: number };

/**
 * Scale that makes a built thing fill its slot: its width reaches the footprint and its height follows the level,
 * so things of the same level look about as big whatever they are. Low kinds (ship, castle) take a share of the height.
 */
export function fitScale(level: number, width: number, height: number, share = 1): Fit {
  const across = Math.min(MAX_WIDEN, FOOTPRINT / Math.max(0.1, width));
  const wanted = (targetHeight(level) * share) / Math.max(0.1, height);
  const up = Math.max(MIN_STRETCH, Math.min(MAX_STRETCH, wanted, across * STRETCH_PER_WIDTH));
  return { across, up };
}
