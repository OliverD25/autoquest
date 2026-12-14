import type { Object3D } from "three";

/** How many extras a built thing carries: each extra is one child group with a list of moving parts. */
export function changeCount(object: Object3D): number {
  return object.children.filter((child) => Array.isArray(child.userData.movers)).length;
}
