import { earnedToolLevel, isToolLine } from "../tools/lines.js";
import { MAX_TIER, tierForLevel } from "./items.js";

/** The highest item tier this browser has seen, per line id, as one JSON object. */
export const ITEMS_KEY = "autoquest.character.items";

type Store = Pick<Storage, "getItem" | "setItem">;
export type ItemLine = { id: string; name: string; level: number };
export type ItemStep = { id: string; name: string; tier: number };

function storage(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const clampTier = (n: unknown): number => Math.max(0, Math.min(Math.floor(Number(n)) || 0, MAX_TIER));

export function parseItems(raw: string | null): Record<string, number> {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).map(([id, tier]) => [id, clampTier(tier)]));
  } catch {
    return {};
  }
}

export function readItems(store: Store | null = storage()): Record<string, number> {
  try {
    return parseItems(store?.getItem(ITEMS_KEY) ?? null);
  } catch {
    return {};
  }
}

/** Saves the revealed tiers. A tier only goes up, so a second tab that is behind never hides what was seen. */
export function writeItems(tiers: Readonly<Record<string, number>>, store: Store | null = storage()): Record<string, number> {
  const next = { ...readItems(store) };
  for (const [id, tier] of Object.entries(tiers)) next[id] = Math.max(next[id] ?? 0, clampTier(tier));
  try {
    store?.setItem(ITEMS_KEY, JSON.stringify(next));
  } catch {
    /* storage may be blocked; the reveal then plays again on the next visit */
  }
  return next;
}

/** The tier a line has earned. A tool line is a tool: its tier is its level. */
export const earnedTier = (line: ItemLine): number => (isToolLine(line.id) ? earnedToolLevel(line.level) : tierForLevel(line.level));

/** What each line has earned. */
export const earnedTiers = (lines: readonly ItemLine[]): Record<string, number> => Object.fromEntries(lines.map((l) => [l.id, earnedTier(l)]));

/** The item steps still to play, line by line, each line from its next tier up. */
export function pendingItems(lines: readonly ItemLine[], revealed: Readonly<Record<string, number>>): ItemStep[] {
  const steps: ItemStep[] = [];
  for (const line of lines) {
    for (let tier = (revealed[line.id] ?? 0) + 1; tier <= earnedTier(line); tier++) steps.push({ id: line.id, name: line.name, tier });
  }
  return steps;
}

export const hasNewItem = (lines: readonly ItemLine[], revealed: Readonly<Record<string, number>>): boolean => pendingItems(lines, revealed).length > 0;

/** The line shown while an item plays. */
export const itemRevealLine = (name: string, itemName: string): string => `${name} · ${itemName}`;
