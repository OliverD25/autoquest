import type { FigureId } from "../../../src/core/character.js";
import type { GameState } from "../types.js";
import { APPROVED_MAX } from "./figures.js";
import { UPGRADE_NAMES } from "./upgrades.js";

/**
 * live: the real character, shown up to what this browser has revealed.
 * demo: the made-up state; never past the approved levels, whatever the address asks.
 * spoil: the dev server only, for agents that check the later levels; it draws any level and remembers nothing.
 */
export type ChoiceMode = "live" | "demo" | "spoil";

export type Choice = { figure: FigureId; level: number; truth: number; mode: ChoiceMode };

/**
 * Which figure and at what level to draw. Demo mode may ask for another one with ?figure=robot&flevel=2, to look at every
 * figure. `dev` is true only on the Vite dev server; the caller passes it so this file stays free of build flags.
 */
export function figureChoice(state: GameState, search = "", dev = false): Choice {
  const truth = state.character?.level ?? state.player.level;
  const params = new URLSearchParams(search);
  const mode: ChoiceMode = dev && params.get("spoil") === "1" ? "spoil" : params.get("demo") === "1" ? "demo" : "live";
  const asked = params.get("figure");
  const figures = Object.keys(UPGRADE_NAMES) as FigureId[];
  const free = mode !== "live";
  const figure = free && asked && figures.includes(asked as FigureId) ? (asked as FigureId) : (state.character?.figure ?? "engineer");
  const askedLevel = Number(params.get("flevel"));
  const wanted = free && Number.isFinite(askedLevel) && askedLevel > 0 ? askedLevel : truth;
  const level = mode === "demo" ? Math.min(wanted, APPROVED_MAX) : wanted;
  return { figure, level, truth, mode };
}
