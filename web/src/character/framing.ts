import type { Box } from "./figures.js";

/** Vertical field of view of the camera, in degrees. */
export const FOV = 24;
/** What must stay in view: half the height and half the width of the figure on its plate, in blocks. */
const HALF_HEIGHT = 4.6;
const HALF_WIDTH = 4.7;
/** The point the camera looks at: the middle of the figure on its plate (three axes: x, up, depth). */
export const TARGET: [number, number, number] = [1, 2.6, 0.5];
/** The camera looks from the +x +y corner of the design, 30 degrees above the ground, as the design draws it. */
export const ELEVATION = (30 * Math.PI) / 180;
export const AZIMUTH = Math.PI / 4;

/** How far the camera must be so the whole figure fits a stage of this width-to-height ratio. */
export function cameraDistance(aspect: number): number {
  const half = Math.tan((FOV * Math.PI) / 360);
  const safeAspect = aspect > 0 ? aspect : 1;
  return Math.max(HALF_HEIGHT / half, HALF_WIDTH / (half * safeAspect));
}

export function cameraOffset(distance: number, azimuth = AZIMUTH): [number, number, number] {
  return [
    distance * Math.cos(ELEVATION) * Math.sin(azimuth),
    distance * Math.sin(ELEVATION),
    distance * Math.cos(ELEVATION) * Math.cos(azimuth),
  ];
}

/** The tile distance of the approved levels: the full stage framing, a little closer because there is no plate. */
const TILE_DISTANCE = cameraDistance(1) * 0.8;
/** The part of the design space a tile always shows (three axes: x, up, depth). */
const TILE_REGION = { lo: [-1.2, 0, -1.2], hi: [3.4, 7.2, 2.0] };

/**
 * Where a picture without the plate looks and from how far, so the whole figure fits however big it grows. The figure is
 * held by the sphere around its blocks; small figures keep the closer approved distance.
 */
export function tileFraming(boxes: readonly Box[], floor = TILE_DISTANCE): { centre: [number, number, number]; distance: number } {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const b of boxes) {
    // See-through parts (a backdrop, a beam) may leave the picture; the solid figure must not.
    if (b.o !== undefined && b.o < 0.7) continue;
    // Design z-up with the front at +y; three is y-up, as build.ts places the blocks.
    // Far extras (wings, a cage, a backdrop) are cut at the edge of the region: on a tile the figure itself must stay big.
    const from = [b.x, b.z, b.y].map((v, i) => Math.max(v, TILE_REGION.lo[i]!));
    const to = [b.x + b.w, b.z + b.h, b.y + b.d].map((v, i) => Math.min(v, TILE_REGION.hi[i]!));
    if (from.some((v, i) => v >= to[i]!)) continue;
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, from[i]!);
      hi[i] = Math.max(hi[i]!, to[i]!);
    }
  }
  if (!Number.isFinite(lo[0]!)) return { centre: [TARGET[0], 3.3, TARGET[2]], distance: TILE_DISTANCE };
  const centre: [number, number, number] = [(lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2];
  const radius = Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) / 2;
  return { centre, distance: Math.max(floor, (radius / Math.sin((FOV * Math.PI) / 360)) * 1.02) };
}
