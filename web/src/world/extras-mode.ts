import type { GameState } from "../types.js";

export type ExtrasMode =
  | { kind: "off" }
  | { kind: "normal" }
  | { kind: "spoil"; only: { thing: string; level: number } | null };

/**
 * Demo mode shows no extras. `?spoil=1` is for agents and works only in the dev server: it draws every extra a level allows
 * without touching the browser's memory, and with `kind` and `tlevel` shows one thing alone.
 */
export function parseExtrasMode(search: string, dev: boolean): ExtrasMode {
  const query = new URLSearchParams(search);
  if (dev && query.get("spoil") === "1") {
    const thing = query.get("kind");
    const level = Number(query.get("tlevel"));
    return { kind: "spoil", only: thing && Number.isFinite(level) && query.has("tlevel") ? { thing, level } : null };
  }
  return query.get("demo") === "1" ? { kind: "off" } : { kind: "normal" };
}

let current: ExtrasMode | null = null;

export function extrasMode(): ExtrasMode {
  current ??= parseExtrasMode(location.search, import.meta.env.DEV);
  return current;
}

export function isDemo(): boolean {
  return new URLSearchParams(location.search).get("demo") === "1";
}

/** For a one-thing review: the state shrinks to one project of the given kind and level. */
export function applySpoil(state: GameState, mode: ExtrasMode): GameState {
  if (mode.kind !== "spoil" || !mode.only) return state;
  const group = state.groups[0];
  const base = state.projects.find((p) => p.group === group?.id) ?? state.projects[0];
  if (!group || !base) return state;
  const project = { ...structuredClone(base), id: "spoil-sheet", name: "Sheet", group: group.id, grows: mode.only.thing as typeof base.grows, level: mode.only.level, momentum: 80, idleDays: 0, effects: [] };
  return { ...state, groups: [group], projects: [project], bosses: [] };
}
