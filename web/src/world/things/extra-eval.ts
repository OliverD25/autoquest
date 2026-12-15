import { ROOF_HEIGHT, towerCount, towerHeight as castleTowerHeight, wallHeight } from "./castle-math.js";
import type { Ctx, Ex, ExtraRecord, Prim } from "./extra-types.js";
import { stageCount } from "./rocket-math.js";
import type { Vec3 } from "./shapes.js";
import { deckCount } from "./ship-math.js";
import { ringCount, ringRadius, trunkHeight } from "./tree-math.js";

/** A tall thing is small on the screen, so its parts are drawn larger (up to twice) to stay visible. */
export function enlargeFactor(height: number): number {
  return Math.min(2, Math.max(1, (height / 3.5) ** 0.6));
}

/** The highest point an extra may reach: 8% over the thing's natural height. */
export function ceiling(height: number): number {
  return height * 1.08;
}

/** The operations a sealed number may use: plain arithmetic and the public growth math of the things. */
const OPS: Record<string, (...args: number[]) => number> = {
  "+": (a, b) => a! + b!,
  "-": (a, b) => a! - b!,
  "*": (a, b) => a! * b!,
  "/": (a, b) => a! / b!,
  "<": (a, b) => (a! < b! ? 1 : 0),
  max: (...a) => Math.max(...a),
  min: (...a) => Math.min(...a),
  cos: (a) => Math.cos(a!),
  sin: (a) => Math.sin(a!),
  ceiling: (a) => ceiling(a!),
  enlarge: (a) => enlargeFactor(a!),
  "castle.roof": () => ROOF_HEIGHT,
  "castle.towerCount": (a) => towerCount(a!),
  "castle.towerHeight": (a) => castleTowerHeight(a!),
  "castle.wallHeight": (a) => wallHeight(a!),
  "rocket.stageCount": (a) => stageCount(a!),
  "ship.deckCount": (a) => deckCount(a!),
  "tree.ringCount": (a) => ringCount(a!),
  "tree.ringRadius": (a, b) => ringRadius(a!, b!),
  "tree.trunkHeight": (a) => trunkHeight(a!),
};

const FIELDS = new Set<string>(["level", "width", "height", "top", "half"]);

export class ExtraDataError extends Error {}

export function evalEx(ex: Ex, ctx: Ctx): number {
  if (typeof ex === "number") return ex;
  if (typeof ex === "string") {
    if (!FIELDS.has(ex)) throw new ExtraDataError(`unknown field ${ex}`);
    return ctx[ex as keyof Ctx];
  }
  const [op, ...args] = ex;
  const fn = OPS[op];
  if (!fn) throw new ExtraDataError(`unknown operation ${op}`);
  return fn(...args.map((a) => evalEx(a, ctx)));
}

const vec = (v: readonly Ex[], ctx: Ctx): Vec3 => [evalEx(v[0]!, ctx), evalEx(v[1]!, ctx), evalEx(v[2]!, ctx)];

/** The parts of one extra for one thing, as the sealed numbers work out, before the sizes are enlarged. */
export function rawParts(record: ExtraRecord, ctx: Ctx): Prim[] {
  return record.parts
    .filter((p) => p.when === undefined || evalEx(p.when, ctx) > 0)
    .map((p) => ({ shape: p.shape, size: vec(p.size, ctx), pos: vec(p.pos, ctx), tone: p.tone, ...(p.glow ? { glow: true } : {}), ...(p.motion ? { motion: p.motion } : {}) }));
}

/** The parts to draw: sizes grow with `enlargeFactor` unless the extra is plain; positions stay. */
export function extraParts(record: ExtraRecord, ctx: Ctx): Prim[] {
  const parts = rawParts(record, ctx);
  if (record.plain) return parts;
  const factor = enlargeFactor(ctx.height);
  return parts.map((p) => ({ ...p, size: p.size.map((v) => v * factor) as Vec3 }));
}
