import { earnedRecordIds, type LooksResponse } from "../../../src/core/looks.js";
import type { GameState } from "../types.js";
import { installLooks } from "./store.js";

let asked = "";
let warned = false;

/**
 * Fetches the looks the state has earned, when that set changed since the last fetch. Resolves to true when new records came.
 * A missing or broken pack is told once on the console; the screen then keeps the public looks.
 */
export async function refreshLooks(state: GameState, get: typeof fetch = fetch): Promise<boolean> {
  const key = [...earnedRecordIds(state)].sort().join(",");
  if (key === asked) return false;
  try {
    const res = await get("/api/looks", { cache: "no-store" });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      throw new Error(body?.message ?? `looks request failed: ${res.status}`);
    }
    const body = (await res.json()) as LooksResponse;
    asked = key;
    return installLooks(body.records ?? {});
  } catch (err) {
    if (!warned) console.warn(`AutoQuest: ${(err as Error).message}`);
    warned = true;
    return false;
  }
}

/** For tests. */
export function resetLooksRequest(): void {
  asked = "";
  warned = false;
}
