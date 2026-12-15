import { Group, type Object3D } from "three";
import { EXTRA_LEVELS } from "../../../../src/core/looks.js";
import { extraRecord } from "../../looks/store.js";
import type { ThingInput } from "./contract.js";
import { extraParts } from "./extra-eval.js";
import type { Ctx, Motion, Prim, Tone } from "./extra-types.js";
import { sceneColor, tint } from "./materials.js";
import { glowPart, part } from "./shapes.js";
import { isRusty } from "./tower-math.js";

/** Natural size of a built thing, as it reports it. A thing with no `bodyTop` (a level 0 form) takes none. */
export function ctxOf(object: Object3D, level: number): Ctx | null {
  const { width, height, bodyTop } = object.userData as { width?: number; height?: number; bodyTop?: number };
  if (width === undefined || height === undefined || bodyTop === undefined) return null;
  return { level, width, height, top: bodyTop, half: width / 2 };
}

const TONES: Record<Tone, string> = { edge: "", amber: "--amber", pink: "--pink", blue: "--blue", leaf: "--leaf", white: "--text" };

function toneColour(tone: Tone, input: ThingInput, rusty: boolean): { edge: string; fill: string } {
  const edge = rusty ? sceneColor("--rust-line") : tone === "edge" ? input.colour : sceneColor(TONES[tone]);
  const fill = rusty ? sceneColor("--rust-fill") : tint(sceneColor("--scene-body"), edge, 0.3);
  return { edge, fill };
}

type Mover = { target: Object3D; motion: Motion; base: number };

function mesh(prim: Prim, input: ThingInput, rusty: boolean): Object3D {
  const { edge, fill } = toneColour(prim.tone, input, rusty);
  return prim.glow ? glowPart(prim.shape, prim.size, [0, 0, 0], edge) : part(prim.shape, prim.size, [0, 0, 0], fill, edge);
}

/** A part sits in a small wrapper so motion moves the wrapper and never the part's own size. */
function build(prim: Prim, input: ThingInput, rusty: boolean, movers: Mover[]): Object3D {
  const item = new Group();
  item.add(mesh(prim, input, rusty));
  const motion = prim.motion;
  if (motion?.kind === "orbit") {
    const [ax, az] = motion.about ?? [0, 0];
    const pivot = new Group();
    pivot.position.set(ax, 0, az);
    item.position.set(prim.pos[0] - ax, prim.pos[1], prim.pos[2] - az);
    pivot.add(item);
    movers.push({ target: pivot, motion, base: 0 });
    return pivot;
  }
  item.position.set(...prim.pos);
  if (motion) movers.push({ target: item, motion, base: motion.kind === "bob" ? prim.pos[1] : 0 });
  return item;
}

/** Builds the extra of one extra level as a group at the thing's origin, or null when this page holds no record of it. A moving part is listed for `updateExtras`. */
export function buildExtra(kind: string, level: number, ctx: Ctx, input: ThingInput): Group | null {
  const record = extraRecord(kind, level);
  if (!record) return null;
  const rusty = isRusty(input.rusty, input.idleDays);
  const group = new Group();
  const movers: Mover[] = [];
  for (const prim of extraParts(record, ctx)) group.add(build(prim, input, rusty, movers));
  group.userData.movers = movers;
  return group;
}

/** Adds every extra whose level is at most `upTo` to the thing. Returns the groups by extra level. */
export function attachExtras(object: Object3D, kind: string, upTo: number, input: ThingInput): Map<number, Group> {
  const added = new Map<number, Group>();
  const ctx = ctxOf(object, input.level);
  if (!ctx) return added;
  for (const level of EXTRA_LEVELS) {
    if (level > upTo) continue;
    const group = buildExtra(kind, level, ctx, input);
    if (!group) continue;
    object.add(group);
    added.set(level, group);
  }
  return added;
}

/** Moves the moving parts. Under reduced motion they stay at rest. */
export function updateExtras(groups: Iterable<Group>, seconds: number, still: boolean): void {
  if (still) return;
  for (const group of groups) {
    for (const { target, motion, base } of group.userData.movers as Mover[]) {
      const phase = ("phase" in motion ? motion.phase : 0) ?? 0;
      const angle = seconds * motion.speed + phase;
      if (motion.kind === "spin" || motion.kind === "orbit") target.rotation.y = angle;
      else if (motion.kind === "bob") target.position.y = base + motion.amp * Math.sin(angle);
      else if (motion.kind === "pulse") target.scale.setScalar(1 + motion.amp * Math.sin(angle));
      else target.visible = Math.sin(angle) > -0.4;
    }
  }
}
