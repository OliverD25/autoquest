import { AmbientLight, BoxGeometry, Color, DirectionalLight, Group, Mesh, MeshStandardMaterial, type Scene } from "three";
import type { FigureId } from "../../../src/core/character.js";
import { type Box, figureBoxes, plateBoxes } from "./figures.js";

/** A glowing part shows its own colour whatever the light: a dim lit base plus the colour as light of its own. */
const GLOW_BASE = 0.3;
const GLOW_INTENSITY = 0.85;

/**
 * Three's physical lights give a white surface only 1/pi of the light's intensity, so the old 0.9 + 1.1 lights drew the
 * palette at about half its brightness (the hat's yellow read as olive). These values make a face that looks up show
 * the palette colour itself, a face to the front about 80% and a side about 60%. The light is white, so the theme tints
 * the plate and the page but not the figure's own colours.
 */
const AMBIENT = 0.45 * Math.PI;
const SUN = { x: 0.15, y: 0.55, z: 0.35 };
const SUN_INTENSITY = Math.hypot(SUN.x, SUN.y, SUN.z) * Math.PI;

export function addFigureLights(scene: Scene): AmbientLight {
  const sun = new DirectionalLight(0xffffff, SUN_INTENSITY);
  sun.position.set(SUN.x * 10, SUN.y * 10, SUN.z * 10);
  const ambient = new AmbientLight(0xffffff, AMBIENT);
  scene.add(ambient, sun);
  return ambient;
}

export const AMBIENT_INTENSITY = AMBIENT;

export type Built = { group: Group; meshes: Array<{ mesh: Mesh; key: string; material: MeshStandardMaterial }>; dispose: () => void };

/** Two boxes with the same key look the same, so a level change keeps them and animates only the others. */
export function boxKey(box: Box): string {
  return `${box.x},${box.y},${box.z},${box.w},${box.d},${box.h},${box.c},${box.g ? 1 : 0},${box.o ?? 1}`;
}

/** The design is z-up with the front at +y. Three is y-up, so a block at (x, y, z) sits at three (x, z, y); the camera looks from the +x +y corner. */
function place(mesh: Mesh, box: Box): void {
  mesh.scale.set(box.w, box.h, box.d);
  mesh.position.set(box.x + box.w / 2, box.z + box.h / 2, box.y + box.d / 2);
}

export type FigureColours = { plate: string; edge: string } | null;

/** The blocks as one group, flat-shaded, with the plate under them when colours are given. It owns its geometry and materials. */
export function buildFigure(figure: FigureId, level: number, plate: FigureColours, items: readonly Box[] = []): Built {
  return buildBoxes([...(plate ? plateBoxes(plate.plate, plate.edge) : []), ...figureBoxes(figure, level), ...items]);
}

/** Any list of blocks as one group. It owns its geometry and materials. */
export function buildBoxes(boxes: readonly Box[]): Built {
  const geometry = new BoxGeometry(1, 1, 1);
  const materials = new Map<string, MeshStandardMaterial>();
  const material = (box: Box): MeshStandardMaterial => {
    const key = `${box.c}|${box.g ? 1 : 0}|${box.o ?? 1}`;
    let m = materials.get(key);
    if (!m) {
      m = new MeshStandardMaterial({ color: new Color(box.c), roughness: 1, metalness: 0 });
      if (box.g) {
        m.color.multiplyScalar(GLOW_BASE);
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
  const meshes: Built["meshes"] = [];
  for (const box of boxes) {
    const m = material(box);
    const mesh = new Mesh(geometry, m);
    place(mesh, box);
    meshes.push({ mesh, key: boxKey(box), material: m });
    // The shadow under the feet is a thin transparent sheet: draw it after the plate it lies on.
    if (box.o !== undefined) mesh.renderOrder = 1;
    group.add(mesh);
  }
  return {
    group,
    meshes,
    dispose: () => {
      geometry.dispose();
      for (const m of materials.values()) m.dispose();
    },
  };
}
