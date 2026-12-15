import { earnedRecordIds, type EarnedInput, levelsOf, type LooksResponse } from "../core/looks.js";
import { LooksPackError, readPack } from "../core/looks-pack.js";

export type LooksAnswer = { status: 200; body: LooksResponse } | { status: 503; body: { error: "looks_unavailable"; message: string } };

/**
 * The answer to GET /api/looks: only the records the current state has earned, worked out again on every request. The
 * request itself has no say in the limit. With no state yet nothing is earned.
 */
export function looksAnswer(stateText: string | null, packFile?: string): LooksAnswer {
  let state: EarnedInput = {};
  if (stateText !== null) {
    try {
      const parsed: unknown = JSON.parse(stateText);
      if (parsed && typeof parsed === "object") state = parsed as EarnedInput;
    } catch {
      state = {};
    }
  }
  try {
    const pack = readPack(packFile);
    const earned = earnedRecordIds(state);
    const records: Record<string, unknown> = {};
    for (const id of pack.ids) if (earned.has(id)) records[id] = pack.open(id);
    return { status: 200, body: { levels: levelsOf(pack.ids), records } };
  } catch (err) {
    if (!(err instanceof LooksPackError)) throw err;
    return { status: 503, body: { error: "looks_unavailable", message: `${err.message} The screen shows only the public looks.` } };
  }
}
