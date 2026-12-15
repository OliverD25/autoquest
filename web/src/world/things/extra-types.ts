import type { ShapeName, Vec3 } from "./shapes.js";

export type Tone = "edge" | "amber" | "pink" | "blue" | "leaf" | "white";

export type Motion =
  | { kind: "spin"; speed: number }
  | { kind: "bob"; speed: number; amp: number; phase?: number }
  /** Goes round the point `about` (x, z) on the ground plane; the middle of the thing when left out. */
  | { kind: "orbit"; speed: number; phase?: number; about?: [number, number] }
  | { kind: "pulse"; speed: number; amp: number; phase?: number }
  | { kind: "blink"; speed: number; phase?: number };

/** One part of an extra, in the thing's own units before the scene fits it to its slot. `pos` is the middle of the base (the middle of a ball). */
export type Prim = { shape: ShapeName; size: Vec3; pos: Vec3; tone: Tone; glow?: boolean; motion?: Motion };

/** What an extra needs to know about the thing it joins. */
export type Ctx = {
  level: number;
  /** Natural width and height of the thing without extras, as it reports them. */
  width: number;
  height: number;
  /** Top of the thing's body: where something can stand on it. */
  top: number;
  /** Half the width. */
  half: number;
};

/**
 * A number in a sealed extra. Parts sit relative to the thing they join, so a number may depend on the thing: a name reads
 * a field of Ctx, and [op, ...args] applies one of the operations in extra-eval.ts.
 */
export type Ex = number | string | [string, ...Ex[]];

/** One part as it comes from the pack. A part with `when` is drawn only when it works out above 0. */
export type PartData = { shape: ShapeName; size: [Ex, Ex, Ex]; pos: [Ex, Ex, Ex]; tone: Tone; glow?: boolean; motion?: Motion; when?: Ex };

/** One extra as it comes from the pack. `plain`: the parts keep their size (they are already as wide as the room allows). */
export type ExtraRecord = { parts: PartData[]; plain?: boolean };
