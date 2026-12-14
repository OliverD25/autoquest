import type { FigureId } from "../../../src/core/character.js";
import type { CharacterScene } from "./scene.js";

let scene: CharacterScene | null = null;
let loading: Promise<void> | null = null;
let host: HTMLElement | null = null;
let want: { figure: FigureId; level: number } | null = null;

function attach(): void {
  if (!scene || !host || !want) return;
  if (scene.element.parentElement !== host) host.appendChild(scene.element);
  scene.setFigure(want.figure, want.level);
  scene.setRunning(!document.hidden);
}

document.addEventListener("visibilitychange", () => scene?.setRunning(host !== null && !document.hidden));

/**
 * The scene is loaded on first use and kept while the Character view is open: the screen is redrawn on every update, and the
 * figure the person turned must stay turned. A new figure or level only swaps the blocks.
 */
export function mountCharacter(into: HTMLElement, figure: FigureId, level: number): void {
  host = into;
  want = { figure, level };
  if (scene) return attach();
  loading ??= import("./scene.js")
    .then((module) => {
      if (!host) return;
      scene = new module.CharacterScene();
      attach();
    })
    .catch(() => {
      host?.setAttribute("data-failed", "");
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
