export const FLOOR_HEIGHT = 0.5;
export const COMPRESS_FROM = 20;
export const COMPRESS_SPAN = 10;
export const RUSTY_IDLE_DAYS = 7;
export const BEACON_MOMENTUM = 60;
const MIN_LIT_SHARE = 0.12;
const MIN_LIT_WINDOWS = 3;

/** One floor per level. A tower never shrinks, and a new project already has one floor. */
export function floorCount(level: number): number {
  return Math.max(1, Math.floor(level));
}

/** A count of units that keeps its steps up to COMPRESS_FROM, then bends smoothly toward a ceiling. */
export function compressed(units: number): number {
  if (units <= COMPRESS_FROM) return units;
  return COMPRESS_FROM + COMPRESS_SPAN * (1 - Math.exp(-(units - COMPRESS_FROM) / COMPRESS_SPAN));
}

/**
 * Height of the tower at a floor boundary. Up to COMPRESS_FROM floors each floor is FLOOR_HEIGHT high.
 * Above it every floor is lower than the one before, so the height grows toward a ceiling and stays smooth.
 */
export function towerHeight(floors: number): number {
  return FLOOR_HEIGHT * compressed(floors);
}

export function isRusty(rusty: boolean, idleDays: number): boolean {
  return rusty || idleDays >= RUSTY_IDLE_DAYS;
}

/** Share of windows that are lit: stage points met, with a small floor while the project is active. */
export function litShare(pointsMet: number, pointsTotal: number, rusty: boolean): number {
  if (rusty) return 0;
  const share = pointsTotal > 0 ? Math.min(1, pointsMet / pointsTotal) : 0;
  return Math.max(MIN_LIT_SHARE, share);
}

export function litWindowCount(windows: number, share: number): number {
  if (share <= 0 || windows <= 0) return 0;
  return Math.min(windows, Math.max(MIN_LIT_WINDOWS, Math.round(windows * share)));
}

export function beaconOn(momentum: number, rusty: boolean): boolean {
  return !rusty && momentum >= BEACON_MOMENTUM;
}
