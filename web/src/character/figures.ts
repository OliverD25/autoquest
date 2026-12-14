import type { FigureId } from "../../../src/core/character.js";
import { secretLevels, type SecretLevel } from "./secret/index.js";

/** The levels that exist. Levels 1 to 3 were approved; the rest are a surprise and live in ./secret/. A higher character level shows the last one. */
export const DESIGNED_MAX = 40;
/** The levels the owner approved on the design board: the demo never shows more. */
export const APPROVED_MAX = 3;

/** One block of a figure. z is up, the front of the figure is +y, g marks a glowing part, o its opacity and t a tag a later level can remove or recolour. */
export type Box = { x: number; y: number; z: number; w: number; d: number; h: number; c: string; g?: boolean; o?: number; t?: string };

export type Palette = Record<string, string>;

export const PAL: Record<FigureId, Palette> = {
  engineer: { suit: "#2f6aa3", suit2: "#24507c", skin: "#e2b48c", boot: "#1b2530", hat: "#f2c230", steel: "#9fb0c2", glow: "#4fe3b0", belt: "#6b4a2a" },
  netrunner: { suit: "#44306e", suit2: "#2f2150", skin: "#d9a98a", boot: "#15101f", hat: "#56408a", steel: "#2a3848", glow: "#ff6fae", glow2: "#4fe3b0", belt: "#1c1430" },
  explorer: { suit: "#9a7748", suit2: "#55663e", skin: "#e2b48c", boot: "#3a2a1c", hat: "#b89058", steel: "#6b4a2a", glow: "#ffc857", scarf: "#ff6fae", belt: "#3a2a1c" },
  robot: { suit: "#8fa3b8", suit2: "#6b7f95", skin: "#a9bbcd", boot: "#2a3848", hat: "#2a3848", steel: "#2a3848", glow: "#5fd4ff", glow2: "#4fe3b0", belt: "#2a3848" },
};

const GLOW: { g: true } = { g: true };
const B = (x: number, y: number, z: number, w: number, d: number, h: number, c: string, extra: { g?: boolean; o?: number; t?: string } = {}): Box => ({ x, y, z, w, d, h, c, ...extra });
const T = (t: string, box: Box): Box => ({ ...box, t });
const tag = (t: string, boxes: Box[]): Box[] => boxes.map((b) => T(t, b));

/** The level a figure is drawn at: a level 0 player shows level 1, and nothing past the designed levels exists yet. */
export function visualLevel(level: number): number {
  return Math.max(1, Math.min(Math.floor(level) || 1, DESIGNED_MAX));
}

function robotBoxes(p: Palette, lvl: number): Box[] {
  const b: Box[] = [...body(p, true)];
  b.push(B(0.7, 0.2, 4.16, 0.6, 0.6, 0.14, p.boot!, { t: "neck" }));
  b.push(B(-0.08, -0.25, 4.3, 2.16, 1.6, 1.55, p.skin!, { t: "head" }));
  b.push(...tag("eyes", [B(0.3, 1.35, 4.95, 0.42, 0.06, 0.42, p.glow!, GLOW), B(1.28, 1.35, 4.95, 0.42, 0.06, 0.42, p.glow!, GLOW)]));
  b.push(B(0.6, 1.35, 4.5, 0.8, 0.05, 0.14, p.boot!, { t: "mouth" }));
  b.push(...tag("antenna", [B(0.92, 0.45, 5.85, 0.16, 0.16, 0.55, p.suit2!), B(0.84, 0.37, 6.4, 0.32, 0.32, 0.32, p.glow2!, GLOW)]));
  b.push(B(0.6, 1.0, 3.1, 0.8, 0.05, 0.6, p.glow2!, { g: true, t: "core" }));
  if (lvl >= 2) {
    b.push(...tag("pauldron", [B(-0.78, 0, 4.1, 0.9, 1.0, 0.34, p.boot!), B(1.88, 0, 4.1, 0.9, 1.0, 0.34, p.boot!)]));
    b.push(...tag("pauldron-glow", [B(-0.78, 1.0, 4.18, 0.9, 0.05, 0.12, p.glow!, GLOW), B(1.88, 1.0, 4.18, 0.9, 0.05, 0.12, p.glow!, GLOW)]));
  }
  if (lvl >= 3) {
    b.push(B(0.25, -0.62, 2.7, 1.5, 0.6, 1.6, p.boot!, { t: "jet" }));
    b.push(...tag("nozzle", [B(0.4, -0.52, 2.42, 0.42, 0.4, 0.28, p.glow!, GLOW), B(1.18, -0.52, 2.42, 0.42, 0.4, 0.28, p.glow!, GLOW)]));
    b.push(...tag("flame", [B(0.4, -0.52, 1.9, 0.42, 0.4, 0.4, p.glow!, { g: true, o: 0.35 }), B(1.18, -0.52, 1.9, 0.42, 0.4, 0.4, p.glow!, { g: true, o: 0.35 })]));
  }
  return b;
}

/** Legs, belt, torso and arms: the same for every figure. The hands of the robot are dark metal. */
function body(p: Palette, robot: boolean): Box[] {
  const hand = robot ? p.boot! : p.skin!;
  return [
    B(-0.05, 0, 0, 0.95, 1.15, 0.5, p.boot!, { t: "bootL" }),
    B(1.1, 0, 0, 0.95, 1.15, 0.5, p.boot!, { t: "bootR" }),
    B(0.02, 0.08, 0.5, 0.82, 0.86, 1.5, p.suit2!, { t: "legL" }),
    B(1.16, 0.08, 0.5, 0.82, 0.86, 1.5, p.suit2!, { t: "legR" }),
    B(0, 0, 2.0, 2, 1, 0.26, p.belt!, { t: "belt" }),
    B(0, 0, 2.26, 2, 1, 1.9, p.suit!, { t: "torso" }),
    B(-0.64, 0.1, 2.3, 0.6, 0.8, 1.8, p.suit2!, { t: "armL" }),
    B(2.04, 0.1, 2.3, 0.6, 0.8, 1.8, p.suit2!, { t: "armR" }),
    B(-0.64, 0.1, 1.94, 0.6, 0.8, 0.36, hand, { t: "handL" }),
    B(2.04, 0.1, 1.94, 0.6, 0.8, 0.36, hand, { t: "handR" }),
  ];
}

const humanHead = (p: Palette): Box => B(0.1, -0.2, 4.16, 1.8, 1.5, 1.5, p.skin!, { t: "head" });

function engineerBoxes(p: Palette, lvl: number): Box[] {
  const b: Box[] = [...body(p, false), humanHead(p)];
  b.push(...tag("eyes", [B(0.42, 1.3, 4.78, 0.3, 0.05, 0.3, "#1b2530"), B(1.28, 1.3, 4.78, 0.3, 0.05, 0.3, "#1b2530")]));
  b.push(...tag("hat", [B(0, -0.3, 5.66, 2.0, 1.7, 0.46, p.hat!), B(0.2, 1.4, 5.66, 1.6, 0.36, 0.14, p.hat!), B(0.72, -0.15, 6.12, 0.56, 1.4, 0.18, p.hat!)]));
  b.push(...tag("stripe", [B(0.26, 1.0, 2.5, 0.26, 0.05, 1.5, p.glow!, GLOW), B(1.48, 1.0, 2.5, 0.26, 0.05, 1.5, p.glow!, GLOW)]));
  if (lvl >= 2) b.push(...tag("wrench", [B(2.2, 0.92, 1.7, 0.26, 0.26, 1.7, p.steel!), B(2.06, 0.92, 3.4, 0.54, 0.26, 0.2, p.steel!), B(2.06, 0.92, 3.6, 0.17, 0.26, 0.3, p.steel!), B(2.43, 0.92, 3.6, 0.17, 0.26, 0.3, p.steel!)]));
  if (lvl >= 3) {
    b.push(...tag("pouch", [B(0.08, 1.0, 1.72, 0.5, 0.2, 0.5, p.belt!), B(1.42, 1.0, 1.72, 0.5, 0.2, 0.5, p.belt!), B(0.86, 1.0, 2.04, 0.28, 0.06, 0.2, p.hat!)]));
    b.push(...tag("lamp", [B(0.3, 1.4, 5.86, 0.6, 0.1, 0.3, p.glow!, GLOW), B(1.1, 1.4, 5.86, 0.6, 0.1, 0.3, p.glow!, GLOW)]));
  }
  return b;
}

function netrunnerBoxes(p: Palette, lvl: number): Box[] {
  const b: Box[] = [...body(p, false), humanHead(p)];
  b.push(B(0.1, 1.3, 4.72, 1.8, 0.07, 0.36, p.glow!, { g: true, t: "visor" }));
  b.push(...tag("hood", [B(-0.06, -0.42, 4.1, 2.12, 0.24, 1.8, p.hat!), B(-0.06, -0.42, 5.66, 2.12, 1.66, 0.24, p.hat!), B(-0.08, -0.2, 4.5, 0.18, 1.3, 1.16, p.hat!), B(1.9, -0.2, 4.5, 0.18, 1.3, 1.16, p.hat!)]));
  b.push(B(0.9, 1.0, 2.3, 0.14, 0.05, 1.8, p.glow!, { g: true, t: "zip" }));
  if (lvl >= 2) b.push(...tag("wrist", [B(-0.68, 0.9, 2.5, 0.68, 0.1, 0.7, p.steel!), B(-0.6, 1.0, 2.6, 0.52, 0.04, 0.5, p.glow2!, GLOW)]));
  if (lvl >= 3) {
    b.push(...tag("shard", [B(3.0, 0.4, 5.0, 0.36, 0.36, 0.36, p.glow!, GLOW), B(-1.5, 0.9, 4.2, 0.28, 0.28, 0.28, p.glow2!, GLOW), B(2.9, 1.3, 3.2, 0.22, 0.22, 0.22, p.glow2!, GLOW)]));
    b.push(B(-0.05, -0.05, 4.0, 2.1, 1.12, 0.2, p.suit2!, { t: "collar" }));
  }
  return b;
}

function explorerBoxes(p: Palette, lvl: number): Box[] {
  const b: Box[] = [...body(p, false), humanHead(p)];
  b.push(...tag("eyes", [B(0.42, 1.3, 4.78, 0.3, 0.05, 0.3, "#3a2a1c"), B(1.28, 1.3, 4.78, 0.3, 0.05, 0.3, "#3a2a1c")]));
  b.push(...tag("hat", [B(-0.35, -0.65, 5.66, 2.7, 2.4, 0.14, p.hat!), B(0.25, -0.05, 5.8, 1.5, 1.2, 0.6, p.hat!)]), B(0.25, 1.15, 5.8, 1.5, 0.04, 0.16, p.belt!, { t: "hatband" }));
  b.push(...tag("scarf", [B(-0.04, -0.06, 3.96, 2.08, 1.14, 0.3, p.scarf!), B(1.3, 1.06, 3.3, 0.4, 0.08, 0.7, p.scarf!)]));
  if (lvl >= 2) b.push(B(0.2, -0.76, 2.4, 1.6, 0.74, 1.7, p.suit2!, { t: "pack" }), B(0.1, -0.82, 4.1, 1.8, 0.6, 0.46, p.scarf!, { t: "packtop" }), ...tag("strap", [B(0.3, 1.0, 2.3, 0.2, 0.04, 1.86, p.belt!), B(1.5, 1.0, 2.3, 0.2, 0.04, 1.86, p.belt!)]));
  if (lvl >= 3) b.push(...tag("lantern", [B(-0.56, 0.95, 1.28, 0.44, 0.44, 0.56, p.glow!, GLOW), B(-0.6, 0.91, 1.84, 0.52, 0.52, 0.1, p.steel!), B(-0.6, 0.91, 1.2, 0.52, 0.52, 0.08, p.steel!)]), B(1.44, 1.0, 1.7, 0.5, 0.18, 0.5, p.belt!, { t: "pouch" }));
  return b;
}

/** The approved boxes of levels 1 to 3. */
function approvedBoxes(kind: FigureId, p: Palette, lvl: number): Box[] {
  if (kind === "robot") return robotBoxes(p, lvl);
  if (kind === "engineer") return engineerBoxes(p, lvl);
  if (kind === "netrunner") return netrunnerBoxes(p, lvl);
  return explorerBoxes(p, lvl);
}

/** Applies one later level: first what it removes, then what it recolours, then what it adds. */
export function applyLevel(boxes: Box[], level: SecretLevel): Box[] {
  const drop = new Set(level.drop ?? []);
  const paint = level.paint ?? {};
  const kept = boxes.filter((b) => !(b.t && drop.has(b.t))).map((b) => (b.t && paint[b.t] ? { ...b, c: paint[b.t]! } : b));
  return [...kept, ...(level.add ?? [])];
}

/** The blocks of one figure at one level. Pure data, so a test needs no WebGL. */
export function figureBoxes(kind: FigureId, level: number): Box[] {
  const p = PAL[kind];
  const lvl = visualLevel(level);
  let boxes = approvedBoxes(kind, p, Math.min(lvl, APPROVED_MAX));
  const later = secretLevels(kind, p);
  for (let n = APPROVED_MAX + 1; n <= lvl; n++) {
    const step = later[n - APPROVED_MAX - 1];
    if (step) boxes = applyLevel(boxes, step);
  }
  return boxes;
}

/** The base plate, big enough for the six item spots around the figure (see items.ts). Its colours come from the theme, so the caller passes them; the shadow under the feet is fixed. */
export function plateBoxes(plate: string, edge: string): Box[] {
  return [
    B(-2.5, -2.5, -0.3, 7.0, 6.0, 0.3, plate),
    B(-2.5, 3.5, -0.3, 7.0, 0.03, 0.08, edge, GLOW),
    B(4.5, -2.5, -0.3, 0.03, 6.0, 0.08, edge, GLOW),
    B(-0.3, -0.25, 0, 2.6, 1.6, 0.02, "#000000", { o: 0.28 }),
  ];
}
