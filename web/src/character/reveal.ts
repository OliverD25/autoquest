import { APPROVED_MAX, DESIGNED_MAX } from "./figures.js";
import { isBigLevel } from "./upgrades.js";

/** The highest level whose upgrade this browser has seen. One number for every figure, so a new figure keeps it. */
export const REVEALED_KEY = "autoquest.character.revealed";

/** A small level takes about 0.9 s on screen, a big one about 1.8 s. */
export const SMALL_MS = 900;
export const BIG_MS = 1800;
/** A short breath before a big level, so it lands as a peak after the steady small ones. */
export const BEFORE_BIG_MS = 350;

type Store = Pick<Storage, "getItem" | "setItem">;

function storage(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The approved levels were seen on the design board, so a browser that has seen nothing starts after them. */
export function parseRevealed(raw: string | null): number {
  const n = Math.floor(Number(raw));
  if (raw === null || raw === "" || !Number.isFinite(n)) return APPROVED_MAX;
  return Math.max(0, Math.min(n, DESIGNED_MAX));
}

export function readRevealed(store: Store | null = storage()): number {
  try {
    return parseRevealed(store?.getItem(REVEALED_KEY) ?? null);
  } catch {
    return APPROVED_MAX;
  }
}

/** Saves a revealed level. It only goes up: a second tab that is behind never hides what was seen. */
export function writeRevealed(level: number, store: Store | null = storage()): number {
  const next = Math.max(readRevealed(store), Math.max(0, Math.min(Math.floor(level) || 0, DESIGNED_MAX)));
  try {
    store?.setItem(REVEALED_KEY, String(next));
  } catch {
    /* storage may be blocked; the reveal then plays again on the next visit */
  }
  return next;
}

/** The character level the figure can reach: there are no upgrades past the last designed level. */
export const reachable = (level: number): number => Math.max(0, Math.min(Math.floor(level) || 0, DESIGNED_MAX));

/** What the figure shows: never more than the browser has revealed, never more than the character has reached. */
export function shownLevel(level: number, revealed: number): number {
  return Math.min(reachable(level), revealed);
}

/** The levels still to play, in order. */
export function pendingLevels(level: number, revealed: number): number[] {
  const out: number[] = [];
  for (let n = Math.max(revealed, 0) + 1; n <= reachable(level); n++) out.push(n);
  return out;
}

export const hasNewUpgrade = (level: number, revealed: number): boolean => reachable(level) > revealed;

export const stepMs = (level: number): number => (isBigLevel(level) ? BIG_MS : SMALL_MS);

/** How long to wait before playing this level: a big one gets a short pause first. */
export const waitBefore = (level: number): number => (isBigLevel(level) ? BEFORE_BIG_MS : 0);

export function easeOutBack(k: number): number {
  const c = 1.70158;
  const x = k - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
}

export function easeInOut(k: number): number {
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

/** The extra light on a new part: up fast when it lands, then fading to nothing by the end of the step. */
export function flashCurve(t: number, delay = 0): number {
  const k = Math.max(0, t - delay) / Math.max(0.01, 1 - delay);
  if (k <= 0) return 0;
  return k < 0.15 ? k / 0.15 : Math.pow(1 - (k - 0.15) / 0.85, 2);
}
