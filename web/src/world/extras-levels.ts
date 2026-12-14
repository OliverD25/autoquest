/** Project levels at which a growing thing gets a hidden extra. Only the levels are public; what an extra is stays secret. */
export const EXTRA_LEVELS = [5, 10, 15, 20, 25, 30, 40, 50] as const;

/** Extras a level has reached, in order. */
export function unlockedExtras(level: number): number[] {
  return EXTRA_LEVELS.filter((l) => l <= level);
}

/** Extras the level has reached that the browser has not shown yet. */
export function pendingExtras(level: number, revealed: number): number[] {
  return unlockedExtras(level).filter((l) => l > revealed);
}

/** The next extra above the level, or null when every extra is reached. */
export function nextExtraLevel(level: number): number | null {
  return EXTRA_LEVELS.find((l) => l > level) ?? null;
}

/** The one line the side card shows. It never names an extra. Demo mode hides the level too. */
export function nextExtraLine(level: number, demo: boolean): string {
  if (demo) return "Next extra: ???";
  const next = nextExtraLevel(level);
  return next === null ? "Every extra found" : `Next extra: ??? at level ${next}`;
}

export const REVEAL_SECONDS = 0.8;

/** A scale for the pop of a new extra: it overshoots a little, then settles at 1. */
export function popScale(progress: number): number {
  const k = Math.min(1, Math.max(0, progress));
  const c = 1.9;
  return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
}
