/** Vertical field of view of the camera, in degrees. */
export const FOV = 24;
/** What must stay in view: half the height and half the width of the figure on its plate, in blocks. */
const HALF_HEIGHT = 4.6;
const HALF_WIDTH = 4.3;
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

export function cameraOffset(distance: number): [number, number, number] {
  return [
    distance * Math.cos(ELEVATION) * Math.sin(AZIMUTH),
    distance * Math.sin(ELEVATION),
    distance * Math.cos(ELEVATION) * Math.cos(AZIMUTH),
  ];
}
