import type { FigureId } from "../../../src/core/character.js";
import { reducedMotion } from "../world/animations.js";
import { pendingLevels, readRevealed, reachable, shownLevel, stepMs, waitBefore, writeRevealed } from "./reveal.js";
import { characterReady, revealOnFigure, showOnFigure } from "./slot.js";
import { isBigLevel } from "./upgrades.js";

/** Told after every step: the level now on the figure, whether more levels follow, and whether this call is a new step. */
export type RevealListener = (shown: number, playing: boolean, stepped: boolean) => void;

/** A pause before the first level, so the person sees the figure as it was before it starts to change. */
const FIRST_WAIT_MS = 800;

let figure: FigureId = "engineer";
let shown = 0;
let target = 0;
let playing = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let listener: RevealListener | null = null;

/** The view is drawn again on every update; the newest one listens. */
export function setRevealListener(fn: RevealListener | null): void {
  listener = fn;
}

export const revealPlaying = (): boolean => playing;

/**
 * Called each time the Character view is drawn. Returns the level to draw now and starts or extends the reveal when the
 * character is above what this browser has seen. With reduced motion everything is marked seen at once.
 */
export function syncReveal(next: FigureId, truth: number): number {
  figure = next;
  target = reachable(truth);
  const revealed = readRevealed();
  if (reducedMotion()) {
    stopReveal();
    if (target > revealed) writeRevealed(target);
    shown = target;
    return shown;
  }
  if (!playing) shown = shownLevel(truth, revealed);
  if (!playing && pendingLevels(truth, revealed).length > 0) {
    playing = true;
    timer = setTimeout(() => void characterReady().then(step), FIRST_WAIT_MS);
  }
  return shown;
}

function step(): void {
  if (!playing) return;
  if (shown >= target) {
    playing = false;
    listener?.(shown, false, false);
    return;
  }
  const level = shown + 1;
  timer = setTimeout(() => {
    if (!playing) return;
    shown = level;
    writeRevealed(level);
    revealOnFigure(figure, level, isBigLevel(level), stepMs(level));
    listener?.(shown, shown < target, true);
    timer = setTimeout(step, stepMs(level));
  }, waitBefore(level));
}

/** Jumps to the end. It changes no game data, only what this browser has seen. */
export function skipReveal(): void {
  clearTimeout(timer);
  playing = false;
  if (target > shown) {
    shown = target;
    writeRevealed(target);
    showOnFigure(figure, target);
  }
  listener?.(shown, false, false);
}

/** Leaving the view pauses the reveal; what was played stays seen and the rest plays on the next visit. */
export function stopReveal(): void {
  clearTimeout(timer);
  playing = false;
}
