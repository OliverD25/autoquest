/** The math of moving the map: pure, with plain numbers, so the tests can check it without a browser or a scene. */

export type V3 = { x: number; y: number; z: number };
export type Ground = { x: number; z: number };
export type Bounds = { x0: number; z0: number; x1: number; z1: number };
export type Ray = { origin: V3; dir: V3 };
/** An orthographic camera: where it stands, its screen axes, and half the size of what it sees in world units. */
export type OrthoView = { position: V3; right: V3; up: V3; forward: V3; halfWidth: number; halfHeight: number };

/** A press and release that moved less than this (in pixels) is a click, not a drag. */
export const CLICK_DISTANCE = 5;
/** The band at the edge of the stage that scrolls the map, and how long the pointer must rest in it first. */
export const EDGE_BAND = 24;
export const EDGE_DELAY = 0.3;
/** Margin around all plates that the view centre may reach, as a share of the longer side of the plates. */
export const BOUNDS_MARGIN = 0.2;

export function isClick(a: { x: number; y: number }, b: { x: number; y: number }, limit = CLICK_DISTANCE): boolean {
  return Math.hypot(b.x - a.x, b.y - a.y) <= limit;
}

/** The ray of an orthographic camera through a point of the screen given from -1 to 1 on both axes (y up). */
export function orthoRay(view: OrthoView, ndc: { x: number; y: number }): Ray {
  const sx = ndc.x * view.halfWidth;
  const sy = ndc.y * view.halfHeight;
  return {
    origin: { x: view.position.x + view.right.x * sx + view.up.x * sy, y: view.position.y + view.right.y * sx + view.up.y * sy, z: view.position.z + view.right.z * sx + view.up.z * sy },
    dir: view.forward,
  };
}

/** Where the ray meets the flat ground at height y, or null when it runs parallel to it or away from it. */
export function groundHit(ray: Ray, y = 0): Ground | null {
  if (Math.abs(ray.dir.y) < 1e-9) return null;
  const t = (y - ray.origin.y) / ray.dir.y;
  if (t < 0) return null;
  return { x: ray.origin.x + ray.dir.x * t, z: ray.origin.z + ray.dir.z * t };
}

/** The part of the ground the camera sees: where the rays through the four screen corners meet it, in drawing order. */
export function viewFrame(view: OrthoView): Ground[] {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => groundHit(orthoRay(view, { x: x ?? 0, y: y ?? 0 }))).filter((g): g is Ground => g !== null);
}

/** How far to move the camera so that the grabbed ground point comes back under the pointer. */
export function panShift(grab: Ground, under: Ground): Ground {
  return { x: grab.x - under.x, z: grab.z - under.z };
}

/** The box the view centre may not leave: around all plates, with a margin. */
export function viewBounds(plates: readonly Bounds[], share = BOUNDS_MARGIN): Bounds | null {
  if (plates.length === 0) return null;
  const x0 = Math.min(...plates.map((p) => p.x0));
  const x1 = Math.max(...plates.map((p) => p.x1));
  const z0 = Math.min(...plates.map((p) => p.z0));
  const z1 = Math.max(...plates.map((p) => p.z1));
  const m = Math.max(x1 - x0, z1 - z0) * share;
  return { x0: x0 - m, z0: z0 - m, x1: x1 + m, z1: z1 + m };
}

export function clampGround(p: Ground, b: Bounds): Ground {
  return { x: Math.min(b.x1, Math.max(b.x0, p.x)), z: Math.min(b.z1, Math.max(b.z0, p.z)) };
}

/** The camera's forward and right directions laid flat on the ground, each of length 1. */
export function heading(forward: V3, right: V3): { forward: Ground; right: Ground } {
  const flat = (v: V3, fallback: Ground) => {
    const len = Math.hypot(v.x, v.z);
    return len < 1e-9 ? fallback : { x: v.x / len, z: v.z / len };
  };
  return { forward: flat(forward, { x: 0, z: -1 }), right: flat(right, { x: 1, z: 0 }) };
}

export type KeyInput = { forward: number; right: number; turn: number };

const KEYS: Record<string, Partial<KeyInput>> = {
  KeyW: { forward: 1 },
  ArrowUp: { forward: 1 },
  KeyS: { forward: -1 },
  ArrowDown: { forward: -1 },
  KeyA: { right: -1 },
  ArrowLeft: { right: -1 },
  KeyD: { right: 1 },
  ArrowRight: { right: 1 },
  KeyQ: { turn: 1 },
  KeyE: { turn: -1 },
};

export function isMoveKey(code: string): boolean {
  return code in KEYS;
}

/** What the held keys ask for (by their place on the keyboard, so other layouts work too). */
export function keyInput(held: Iterable<string>): KeyInput {
  const out: KeyInput = { forward: 0, right: 0, turn: 0 };
  for (const code of held) {
    const k = KEYS[code];
    if (!k) continue;
    out.forward += k.forward ?? 0;
    out.right += k.right ?? 0;
    out.turn += k.turn ?? 0;
  }
  return { forward: Math.sign(out.forward), right: Math.sign(out.right), turn: Math.sign(out.turn) };
}

/** The ground step for a forward/right input relative to the camera heading. Diagonals are not faster. */
export function groundStep(axes: { forward: Ground; right: Ground }, input: { forward: number; right: number }, distance: number): Ground {
  const x = axes.forward.x * input.forward + axes.right.x * input.right;
  const z = axes.forward.z * input.forward + axes.right.z * input.right;
  const len = Math.hypot(x, z);
  return len < 1e-9 ? { x: 0, z: 0 } : { x: (x / len) * distance, z: (z / len) * distance };
}

/** The camera position turned around the target about the vertical axis. */
export function turnAround(position: V3, target: V3, angle: number): V3 {
  const dx = position.x - target.x;
  const dz = position.z - target.z;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: target.x + dx * c + dz * s, y: position.y, z: target.z - dx * s + dz * c };
}

/** Which edge band of a w by h stage the point is in: right is -1, 0 or 1; forward is 1 at the top edge and -1 at the bottom. */
export function edgeDirection(x: number, y: number, w: number, h: number, band = EDGE_BAND): { right: number; forward: number } {
  if (x < 0 || y < 0 || x > w || y > h) return { right: 0, forward: 0 };
  return { right: x < band ? -1 : x > w - band ? 1 : 0, forward: y < band ? 1 : y > h - band ? -1 : 0 };
}

/** Starts the edge scroll only after the pointer has rested in the band for the delay; leaving the band starts the wait again. */
export class EdgeTimer {
  private since: number | null = null;

  update(dir: { right: number; forward: number }, now: number, delay = EDGE_DELAY): { right: number; forward: number } | null {
    if (dir.right === 0 && dir.forward === 0) {
      this.since = null;
      return null;
    }
    this.since ??= now;
    return now - this.since >= delay ? dir : null;
  }

  reset(): void {
    this.since = null;
  }
}
