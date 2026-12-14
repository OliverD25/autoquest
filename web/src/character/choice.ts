import type { FigureId } from "../../../src/core/character.js";
import type { GameState } from "../types.js";
import { UPGRADE_NAMES } from "./upgrades.js";

/** Which figure and at what level to draw. Demo mode may ask for another one with ?figure=robot&flevel=2, to look at every figure. */
export function figureChoice(state: GameState, search = ""): { figure: FigureId; level: number; truth: number } {
  const truth = state.character?.level ?? state.player.level;
  const params = new URLSearchParams(search);
  const demo = params.get("demo") === "1";
  const asked = params.get("figure");
  const figures = Object.keys(UPGRADE_NAMES) as FigureId[];
  const figure = demo && asked && figures.includes(asked as FigureId) ? (asked as FigureId) : (state.character?.figure ?? "engineer");
  const askedLevel = Number(params.get("flevel"));
  const level = demo && Number.isFinite(askedLevel) && askedLevel > 0 ? askedLevel : truth;
  return { figure, level, truth };
}
