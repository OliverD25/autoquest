import { extraRecordId, figureRecordId, itemRecordId, lineKey, toolRecordId } from "../../../src/core/looks.js";
import type { Box } from "../character/figures.js";
import type { ExtraRecord } from "../world/things/extra-types.js";

/** One later figure level: removed tags, recoloured tags, then new boxes, with the colours already filled in. */
export type FigureStep = { name: string; add?: Box[]; drop?: string[]; paint?: Record<string, string> };

/** One item tier: its blocks in the item's own frame, and where a picture of the line looks from. */
export type ItemRecord = { name: string; boxes: Box[]; frame?: { centre: [number, number, number]; distance: number } };

/** One tool level: its blocks in the module's own frame. A block colour is a hex, or a colour role the screen fills in with the tool's colour. */
export type ToolRecord = { boxes: Box[] };

/**
 * The earned looks this page holds. They come from the server (load.ts) and never from the page's own code, so a look the
 * player has not reached is not in the browser at all.
 */
const records = new Map<string, unknown>();

/** Adds records. Returns true when at least one was new. */
export function installLooks(next: Readonly<Record<string, unknown>>): boolean {
  let fresh = false;
  for (const [id, value] of Object.entries(next)) {
    if (!records.has(id)) fresh = true;
    records.set(id, value);
  }
  return fresh;
}

export function hasLook(id: string): boolean {
  return records.has(id);
}

/** For tests: forget every record. */
export function clearLooks(): void {
  records.clear();
}

export const figureStep = (figure: string, level: number): FigureStep | undefined => records.get(figureRecordId(figure, level)) as FigureStep | undefined;

export const itemRecord = (lineId: string, tier: number): ItemRecord | undefined => records.get(itemRecordId(lineKey(lineId), tier)) as ItemRecord | undefined;

export const extraRecord = (kind: string, level: number): ExtraRecord | undefined => records.get(extraRecordId(kind, level)) as ExtraRecord | undefined;

export const toolRecord = (level: number): ToolRecord | undefined => records.get(toolRecordId(level)) as ToolRecord | undefined;
