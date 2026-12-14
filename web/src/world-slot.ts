import type { Change } from "./changes.js";
import { h } from "./dom.js";
import type { GameState } from "./types.js";
import type { WorldHandle } from "./world/component.js";

let handle: WorldHandle | null = null;
let loading: Promise<void> | null = null;
let host: HTMLElement | null = null;
let latest: GameState | null = null;
let active = false;

function attach(): void {
  if (!handle || !host) return;
  if (handle.element.parentElement !== host) host.appendChild(handle.element);
  if (latest) handle.update(latest);
  handle.setActive(active);
}

/** The world is loaded on first use, kept alive, and moved into whichever screen shows it. */
export function mountWorld(into: HTMLElement, state: GameState): void {
  host = into;
  latest = state;
  active = true;
  if (handle) return attach();
  loading ??= import("./world/component.js").then((module) => {
    handle = module.createWorld();
    attach();
  });
}

export function playWorld(changes: Change[]): void {
  handle?.play(changes);
}

export function pauseWorld(): void {
  active = false;
  host = null;
  handle?.setActive(false);
}

export function worldPanel(state: GameState): HTMLElement {
  const panel = h("section", { class: "panel world-panel", "aria-label": "World" });
  mountWorld(panel, state);
  return panel;
}

export function worldFull(state: GameState): HTMLElement {
  const box = h("section", { class: "world-full", "aria-label": "World" });
  mountWorld(box, state);
  return box;
}
