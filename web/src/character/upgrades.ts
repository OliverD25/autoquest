import type { FigureId } from "../../../src/core/character.js";
import { APPROVED_MAX, DESIGNED_MAX, PAL } from "./figures.js";
import { secretLevels } from "./secret/index.js";

/** The names of the approved first upgrades, one per level. */
export const UPGRADE_NAMES: Record<FigureId, string[]> = {
  engineer: ["Hard hat", "Wrench", "Tool belt"],
  netrunner: ["Hood and visor", "Wrist screen", "Data shards"],
  explorer: ["Hat and scarf", "Backpack", "Lantern"],
  robot: ["Antenna and core", "Shoulder plates", "Jet pack"],
};

/** The name of one level's upgrade. Callers show it only once that level is revealed. */
export function upgradeName(figure: FigureId, level: number): string {
  if (level <= APPROVED_MAX) return UPGRADE_NAMES[figure][level - 1] ?? "";
  return secretLevels(figure, PAL[figure])[level - APPROVED_MAX - 1]?.name ?? "";
}

export type UpgradeSlot = { level: number; state: "revealed" | "next" | "locked"; big: boolean; name?: string };

/** How many revealed slots the row keeps, and how many dim locked ones follow the next slot. */
const REVEALED_SLOTS = 3;
const LOCKED_SLOTS = 3;

/** Every fifth level is a big one: its slot is wider. */
export const isBigLevel = (level: number): boolean => level > 0 && level % 5 === 0;

const clampShown = (level: number): number => Math.max(0, Math.min(Math.floor(level) || 0, DESIGNED_MAX));

/** The row of slots: the last revealed ones with their names, then the next one, then dim locked ones. Only revealed slots carry a name. */
export function upgradeSlots(figure: FigureId, revealed: number): UpgradeSlot[] {
  const shown = clampShown(revealed);
  const slots: UpgradeSlot[] = [];
  for (let n = Math.max(1, shown - REVEALED_SLOTS + 1); n <= shown; n++) slots.push({ level: n, state: "revealed", big: isBigLevel(n), name: upgradeName(figure, n) });
  const last = Math.min(DESIGNED_MAX, shown + 1 + LOCKED_SLOTS);
  for (let n = shown + 1; n <= last; n++) slots.push({ level: n, state: n === shown + 1 ? "next" : "locked", big: isBigLevel(n) });
  return slots;
}

/** The level of the next upgrade, or null when every upgrade that exists is revealed. */
export function nextUpgradeLevel(revealed: number): number | null {
  const shown = clampShown(revealed);
  return shown >= DESIGNED_MAX ? null : shown + 1;
}

export function slotLabel(slot: UpgradeSlot): string {
  return `LVL ${slot.level}${slot.big ? " · BIG" : ""}`;
}

/** The line under the slots. */
export function nextUpgradeText(revealed: number): string {
  const next = nextUpgradeLevel(revealed);
  if (next === null) return "You have every upgrade that exists today. More will come.";
  return `Next upgrade at level ${next}. Nobody tells you what it is. Every fifth level changes the whole figure.`;
}

/** The line shown while a level plays. */
export const revealLine = (figure: FigureId, level: number): string => `LVL ${level} · ${upgradeName(figure, level)}`;
