import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from "three";
import type { FigureId } from "../../../src/core/character.js";
import { type Box, figureBoxes, plateBoxes } from "./figures.js";

/** Glowing parts light themselves; the scene lights do the rest. */
const GLOW_INTENSITY = 0.9;

export type Built = { group: Group; dispose: () => void };

/** The design is z-up with the front at +y. Three is y-up, so a block at (x, y, z) sits at three (x, z, y); the camera looks from the +x +y corner. */
function place(mesh: Mesh, box: Box): void {
  mesh.scale.set(box.w, box.h, box.d);
  mesh.position.set(box.x + box.w / 2, box.z + box.h / 2, box.y + box.d / 2);
}

export type FigureColours = { plate: string; edge: string } | null;

/** The blocks as one group, flat-shaded, with the plate under them when colours are given. It owns its geometry and materials. */
export function buildFigure(figure: FigureId, level: number, plate: FigureColours): Built {
  const geometry = new BoxGeometry(1, 1, 1);
  const materials = new Map<string, MeshStandardMaterial>();
  const material = (box: Box): MeshStandardMaterial => {
    const key = `${box.c}|${box.g ? 1 : 0}|${box.o ?? 1}`;
    let m = materials.get(key);
    if (!m) {
      m = new MeshStandardMaterial({ color: new Color(box.c), roughness: 0.85, metalness: 0.1 });
      if (box.g) {
        m.emissive = new Color(box.c);
        m.emissiveIntensity = GLOW_INTENSITY;
      }
      if (box.o !== undefined) {
        m.transparent = true;
        m.opacity = box.o;
        m.depthWrite = false;
      }
      materials.set(key, m);
    }
    return m;
  };
  const group = new Group();
  const boxes = [...(plate ? plateBoxes(plate.plate, plate.edge) : []), ...figureBoxes(figure, level)];
  for (const box of boxes) {
    const mesh = new Mesh(geometry, material(box));
    place(mesh, box);
    // The shadow under the feet is a thin transparent sheet: draw it after the plate it lies on.
    if (box.o !== undefined) mesh.renderOrder = 1;
    group.add(mesh);
  }
  return {
    group,
    dispose: () => {
      geometry.dispose();
      for (const m of materials.values()) m.dispose();
    },
  };
}
