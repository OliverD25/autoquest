import { itemName, levelForTier } from "./items.js";
import type { ItemLine } from "./items-state.js";

/** One row of the panel "Items from how you work". */
export type ItemRow = { id: string; line: string; tier: number; name: string | null; label: string; next: string };

/**
 * The rows of the panel. A line with a revealed tier shows its item; any other line shows "???". Nothing here tells how
 * many tiers exist: the last line only says that every item is found. Demo shows no item and no level number.
 */
export function itemRows(lines: readonly ItemLine[], revealed: Readonly<Record<string, number>>, demo: boolean): ItemRow[] {
  return lines.map((line) => {
    const tier = demo ? 0 : (revealed[line.id] ?? 0);
    if (demo) return { id: line.id, line: line.name, tier: 0, name: null, label: "???", next: `grows with your ${line.name} work` };
    const at = levelForTier(tier + 1);
    const next = at === null ? "every item found" : tier === 0 ? `first item at ${line.name} level ${at}` : `next: ??? at ${line.name} level ${at}`;
    if (tier === 0) return { id: line.id, line: line.name, tier, name: null, label: "???", next };
    return { id: line.id, line: line.name, tier, name: itemName(line.id, tier), label: `${line.name} · item ${tier}`, next };
  });
}
