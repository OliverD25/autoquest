import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { themeColor } from "../theme.js";
import type { GrowThing } from "./things/contract.js";
import { shareGeometry } from "./things/materials.js";

export const GROW_SECONDS = 1.2;
export const POP_SECONDS = 1.5;
const GLOW_OPACITY = 0.5;

const glowBox = shareGeometry(new BoxGeometry(1, 1, 1));

export type Grow = { start: number; from: number; glow: Mesh };

export function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function easeOut(k: number): number {
  const x = Math.min(1, Math.max(0, k));
  return 1 - (1 - x) ** 3;
}

/** The scale a thing starts from after a level up: a visible step below its new height, never zero. */
export function growFrom(oldHeight: number, newHeight: number): number {
  if (newHeight <= 0) return 1;
  return Math.min(0.92, Math.max(0.35, oldHeight / newHeight));
}

export function startGrow(holder: Group, footprint: number, height: number, from: number, now: number): Grow {
  const glow = new Mesh(glowBox, new MeshBasicMaterial({ color: new Color(themeColor("--accent")), transparent: true, opacity: GLOW_OPACITY, depthWrite: false }));
  glow.scale.set(footprint * 0.9, height, footprint * 0.9);
  glow.position.y = height / 2;
  holder.add(glow);
  return { start: now, from, glow };
}

/** Returns false once the animation is over and the glow is gone. */
export function stepGrow(grow: Grow, thing: GrowThing, object: Object3D, now: number): boolean {
  const k = (now - grow.start) / GROW_SECONDS;
  const done = k >= 1;
  const e = easeOut(k);
  if (thing.animateGrow) thing.animateGrow(object, done ? 1 : e);
  else object.scale.y = done ? 1 : grow.from + (1 - grow.from) * e;
  (grow.glow.material as MeshBasicMaterial).opacity = done ? 0 : GLOW_OPACITY * (1 - k);
  if (done) endGrow(grow);
  return !done;
}

export function endGrow(grow: Grow): void {
  grow.glow.removeFromParent();
  (grow.glow.material as MeshBasicMaterial).dispose();
}

/** A "+N XP" label that floats up from the thing and fades. Its own timer removes it. */
export function xpPop(holder: Group, height: number, amount: number): void {
  const div = document.createElement("div");
  div.className = "world-xp";
  const text = document.createElement("span");
  text.textContent = `+${amount} XP`;
  div.appendChild(text);
  const tag = new CSS2DObject(div);
  tag.position.set(0, height + 0.4, 0);
  holder.add(tag);
  window.setTimeout(() => {
    tag.removeFromParent();
    div.remove();
  }, POP_SECONDS * 1000);
}
