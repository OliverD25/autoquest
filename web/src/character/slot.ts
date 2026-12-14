import type { FigureId } from "../../../src/core/character.js";
import type { Box } from "./figures.js";
import type { CharacterScene } from "./scene.js";

let scene: CharacterScene | null = null;
let loading: Promise<void> | null = null;
let host: HTMLElement | null = null;
let want: { figure: FigureId; level: number; items: readonly Box[] } | null = null;
let waiting: Array<() => void> = [];

function attach(): void {
  if (!scene || !host || !want) return;
  if (scene.element.parentElement !== host) host.appendChild(scene.element);
  scene.setFigure(want.figure, want.level, want.items);
  scene.setRunning(!document.hidden);
}

function wake(): void {
  const done = waiting;
  waiting = [];
  for (const resolve of done) resolve();
}

/** Resolves once the scene is on the page, or at once when it already is. Also resolves when loading failed, so a reveal still ends. */
export function characterReady(): Promise<void> {
  if (scene && host) return Promise.resolve();
  return new Promise((resolve) => waiting.push(resolve));
}

/** Draws a level, with the items on the plate, at once and with no animation. */
export function showOnFigure(figure: FigureId, level: number, items: readonly Box[] = []): void {
  want = { figure, level, items };
  scene?.setFigure(figure, level, items);
}

/** Plays one level, or one new item, on the figure. Without a scene it only remembers it, so the figure is right once the scene loads. */
export function revealOnFigure(figure: FigureId, level: number, big: boolean, ms: number, items: readonly Box[] = []): void {
  want = { figure, level, items };
  if (scene && host) scene.revealLevel(figure, level, big, ms, items);
}

document.addEventListener("visibilitychange", () => scene?.setRunning(host !== null && !document.hidden));

/**
 * The scene is loaded on first use and kept while the Character view is open: the screen is redrawn on every update, and the
 * figure the person turned must stay turned. A new figure or level only swaps the blocks.
 */
export function mountCharacter(into: HTMLElement, figure: FigureId, level: number, items: readonly Box[] = []): void {
  host = into;
  want = { figure, level, items };
  if (scene) {
    attach();
    return wake();
  }
  loading ??= import("./scene.js")
    .then((module) => {
      if (!host) return;
      scene = new module.CharacterScene();
      attach();
      wake();
    })
    .catch(() => {
      host?.setAttribute("data-failed", "");
      wake();
    })
    .finally(() => {
      loading = null;
    });
}

/** Leaving the view frees the renderer, the geometry and the materials. */
export function disposeCharacter(): void {
  host = null;
  want = null;
  scene?.dispose();
  scene = null;
}
