import type { FigureId } from "../../../src/core/character.js";
import { reducedMotion } from "../world/animations.js";
import { placedItems } from "./items.js";
import { earnedTiers, hasNewItem, type ItemLine, type ItemStep, pendingItems, readItems, writeItems } from "./items-state.js";
import { pendingLevels, readRevealed, reachable, SMALL_MS, shownLevel, stepMs, waitBefore, writeRevealed } from "./reveal.js";
import { characterReady, revealOnFigure, showOnFigure } from "./slot.js";
import { isBigLevel } from "./upgrades.js";

/** Told after every step: the level now on the figure, whether more steps follow, whether this call is a new step, and the item that step played (if any). */
export type RevealListener = (shown: number, playing: boolean, stepped: boolean, item: ItemStep | null) => void;

/** A pause before the first level, so the person sees the figure as it was before it starts to change. */
const FIRST_WAIT_MS = 800;

let figure: FigureId = "engineer";
let shown = 0;
let target = 0;
let lines: ItemLine[] = [];
let itemsSeen: Record<string, number> = {};
let playing = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let listener: RevealListener | null = null;

/** The view is drawn again on every update; the newest one listens. */
export function setRevealListener(fn: RevealListener | null): void {
  listener = fn;
}

export const revealPlaying = (): boolean => playing;

/** The item tiers on the plate right now, per line id. */
export const itemsNow = (): Record<string, number> => itemsSeen;

const more = (): boolean => shown < target || hasNewItem(lines, itemsSeen);
const drawn = () => placedItems(lines, itemsSeen);

/**
 * Called each time the Character view is drawn. Returns the level to draw now and starts or extends the reveal when the
 * character is above what this browser has seen: first the levels, then the items. With reduced motion everything is
 * marked seen at once.
 */
export function syncReveal(next: FigureId, truth: number, nextLines: ItemLine[] = []): number {
  figure = next;
  target = reachable(truth);
  lines = nextLines;
  const revealed = readRevealed();
  if (reducedMotion()) {
    stopReveal();
    if (target > revealed) writeRevealed(target);
    itemsSeen = writeItems(earnedTiers(lines));
    shown = target;
    return shown;
  }
  if (!playing) {
    shown = shownLevel(truth, revealed);
    itemsSeen = readItems();
  }
  if (!playing && (pendingLevels(truth, revealed).length > 0 || hasNewItem(lines, itemsSeen))) {
    playing = true;
    timer = setTimeout(() => void characterReady().then(step), FIRST_WAIT_MS);
  }
  return shown;
}

function step(): void {
  if (!playing) return;
  if (shown < target) {
    const level = shown + 1;
    timer = setTimeout(() => {
      if (!playing) return;
      shown = level;
      writeRevealed(level);
      revealOnFigure(figure, level, isBigLevel(level), stepMs(level), drawn());
      listener?.(shown, more(), true, null);
      timer = setTimeout(step, stepMs(level));
    }, waitBefore(level));
    return;
  }
  const item = pendingItems(lines, itemsSeen)[0];
  if (!item) {
    playing = false;
    listener?.(shown, false, false, null);
    return;
  }
  itemsSeen = writeItems({ ...itemsSeen, [item.id]: item.tier });
  revealOnFigure(figure, Math.max(1, shown), false, SMALL_MS, drawn());
  listener?.(shown, more(), true, item);
  timer = setTimeout(step, SMALL_MS);
}

/** Jumps to the end. It changes no game data, only what this browser has seen. */
export function skipReveal(): void {
  clearTimeout(timer);
  playing = false;
  if (target > shown) {
    shown = target;
    writeRevealed(target);
  }
  itemsSeen = writeItems(earnedTiers(lines));
  showOnFigure(figure, Math.max(1, shown), drawn());
  listener?.(shown, false, false, null);
}

/** Leaving the view pauses the reveal; what was played stays seen and the rest plays on the next visit. */
export function stopReveal(): void {
  clearTimeout(timer);
  playing = false;
}
