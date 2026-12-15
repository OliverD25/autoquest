import { TOOL_MAX_LEVEL } from "../../../src/core/looks.js";
import type { Box } from "../character/figures.js";
import { toolRecord } from "../looks/store.js";

export { TOOL_MAX_LEVEL };

const PLINTH = "#15202b";
const BODY = "#2a3848";
const OUTLINE = "#1c2a38";

/** One block in the module's own frame: x, y and z start at 0 at the module's corner. */
const box = (x: number, y: number, z: number, w: number, d: number, h: number, c: string, extra: { g?: boolean } = {}): Box => ({ x, y, z, w, d, h, c, ...extra });

/** A tool that no use has proven yet: a dark outline of the module, with no light. */
function level0(): Box[] {
  return [box(-0.1, -0.1, 0, 0.9, 0.7, 0.12, OUTLINE), box(0, 0, 0.12, 0.7, 0.5, 1.1, OUTLINE), box(0.2, 0.1, 1.22, 0.3, 0.3, 0.12, OUTLINE)];
}

/** Level 1, one proven use: the solid module with a lit stripe on its front and a lit cap, in the tool's colour. */
function level1(colour: string): Box[] {
  return [box(-0.1, -0.1, 0, 0.9, 0.7, 0.12, PLINTH), box(0, 0, 0.12, 0.7, 0.5, 1.1, BODY), box(0.1, 0.5, 0.42, 0.5, 0.04, 0.5, colour, { g: true }), box(0.2, 0.1, 1.22, 0.3, 0.3, 0.12, colour, { g: true })];
}

const mix = (a: string, b: string, k: number): string => {
  const n = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k).toString(16).padStart(2, "0")).join("")}`;
};

/** The colour roles a sealed tool look may use besides plain hex colours. */
export function roleColour(role: string, colour: string): string {
  if (role === "tool") return colour;
  if (role === "tool-dim") return mix(colour, "#0a0e13", 0.55);
  if (role === "tool-light") return mix(colour, "#ffffff", 0.55);
  return role;
}

/** The highest tool level this page can draw for a tool of this level: 0 and 1 are public, 2 and up need a record. */
export function toolLookLevel(level: number): number {
  const n = Math.max(0, Math.min(Math.floor(level) || 0, TOOL_MAX_LEVEL));
  for (let at = n; at >= 2; at--) if (toolRecord(at)) return at;
  return Math.min(n, 1);
}

/** The blocks of one tool at one level, in the module's own frame, in the tool's colour. A level this page has no record of shows the level 1 look. */
export function toolBoxes(colour: string, level: number): Box[] {
  const at = toolLookLevel(level);
  if (at === 0) return level0();
  if (at === 1) return level1(colour);
  return (toolRecord(at)?.boxes ?? []).map((b) => ({ ...b, c: roleColour(b.c, colour) }));
}

/** Every tool picture is framed like the biggest module, so a tool's growth shows as growth and not as a change of zoom. */
export const TOOL_FRAME_BOXES: Box[] = [{ x: -0.15, y: -0.15, z: 0, w: 1.0, d: 0.9, h: 2.1, c: "#000000" }];
