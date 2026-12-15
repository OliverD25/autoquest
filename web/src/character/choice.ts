import type { FigureId } from "../../../src/core/character.js";
import type { GameState } from "../types.js";
import { APPROVED_MAX } from "./figures.js";
import { UPGRADE_NAMES } from "./upgrades.js";

/**
 * live: the real character, shown up to what this browser has revealed.
 * demo: the made-up state; never past the approved levels, whatever the address asks.
 */
export type ChoiceMode = "live" | "demo";

export type Choice = { figure: FigureId; level: number; truth: number; mode: ChoiceMode };

/**
 * Which figure and at what level to draw. Demo mode may ask for another one with ?figure=robot&flevel=2, to look at every
 * figure.
 */
export function figureChoice(state: GameState, search = ""): Choice {
  const truth = state.character?.level ?? state.player.level;
  const params = new URLSearchParams(search);
  const mode: ChoiceMode = params.get("demo") === "1" ? "demo" : "live";
  const asked = params.get("figure");
  const figures = Object.keys(UPGRADE_NAMES) as FigureId[];
  const free = mode === "demo";
  const figure = free && asked && figures.includes(asked as FigureId) ? (asked as FigureId) : (state.character?.figure ?? "engineer");
  const askedLevel = Number(params.get("flevel"));
  const wanted = free && Number.isFinite(askedLevel) && askedLevel > 0 ? askedLevel : truth;
  const level = free ? Math.min(wanted, APPROVED_MAX) : wanted;
  return { figure, level, truth, mode };
}
