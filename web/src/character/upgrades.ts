import type { FigureId } from "../../../src/core/character.js";
import { DESIGNED_MAX } from "./figures.js";

/** The names of the approved first upgrades, one per level. */
export const UPGRADE_NAMES: Record<FigureId, string[]> = {
  engineer: ["Hard hat", "Wrench", "Tool belt"],
  netrunner: ["Hood and visor", "Wrist screen", "Data shards"],
  explorer: ["Hat and scarf", "Backpack", "Lantern"],
  robot: ["Antenna and core", "Shoulder plates", "Jet pack"],
};

export type UpgradeSlot = { level: number; state: "revealed" | "next" | "locked"; big: boolean; name?: string };

const LOCKED_SLOTS = 3;

/** Every fifth level is a big one: its slot is wider. */
export const isBigLevel = (level: number): boolean => level > 0 && level % 5 === 0;

/** The row of slots: what the level has revealed, then the next one, then dim locked ones. Nothing past the designed levels has a name. */
export function upgradeSlots(figure: FigureId, level: number): UpgradeSlot[] {
  const shown = Math.max(0, Math.min(Math.floor(level) || 0, DESIGNED_MAX));
  const slots: UpgradeSlot[] = [];
  for (let n = 1; n <= shown; n++) slots.push({ level: n, state: "revealed", big: isBigLevel(n), name: UPGRADE_NAMES[figure][n - 1] ?? "" });
  for (let n = shown + 1; n <= shown + 1 + LOCKED_SLOTS; n++) slots.push({ level: n, state: n === shown + 1 ? "next" : "locked", big: isBigLevel(n) });
  return slots;
}

export function nextUpgradeLevel(level: number): number {
  return Math.max(0, Math.min(Math.floor(level) || 0, DESIGNED_MAX)) + 1;
}

export function slotLabel(slot: UpgradeSlot): string {
  return `LVL ${slot.level}${slot.big ? " · BIG" : ""}`;
}
