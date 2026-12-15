import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { FigureId } from "../../../src/core/character.js";
import { addFigureLights, type Built, buildBoxes, buildFigure } from "./build.js";
import { figureBoxes, type Box } from "./figures.js";
import { AZIMUTH, cameraDistance, cameraOffset, FOV, TARGET, tileFraming } from "./framing.js";
import { itemRecord } from "../looks/store.js";
import { itemLocalBoxes } from "./items.js";
import { TOOL_FRAME_BOXES, toolBoxes } from "../tools/module.js";

const SIZE = 160;

/** One frame of a built group as an image address. It uses its own renderer and frees it at once. */
function shoot(built: Built, centre: readonly number[], distance: number, size: number, azimuth: number): string | null {
  let renderer: WebGLRenderer | null = null;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new Scene();
    addFigureLights(scene);
    scene.add(built.group);
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
    const [dx, dy, dz] = cameraOffset(distance, azimuth);
    camera.position.set(centre[0]! + dx, centre[1]! + dy, centre[2]! + dz);
    camera.lookAt(centre[0]!, centre[1]!, centre[2]!);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/png");
  } catch {
    return null;
  } finally {
    built.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
}

/**
 * One picture of a figure, without the plate, as an image address. It draws a single frame with its own renderer and
 * frees it at once, so the Main view does not keep a second live WebGL scene. The caller keeps the result.
 */
export function figureImage(figure: FigureId, level: number, size = SIZE, azimuth = AZIMUTH): string | null {
  const { centre, distance } = tileFraming(figureBoxes(figure, level));
  return shoot(buildFigure(figure, level, null), centre, distance, size, azimuth);
}

/** One picture of an item tier alone (no plate, no figure). Every tier of a line is framed like its biggest one, so growth shows: the pack gives that frame with each tier. */
export function itemImage(lineId: string, tier: number, size = SIZE, azimuth = AZIMUTH): string | null {
  const boxes = itemLocalBoxes(lineId, tier);
  const { centre, distance } = itemRecord(lineId, tier)?.frame ?? tileFraming(boxes, 0);
  return shoot(buildBoxes(boxes), centre, distance, size, azimuth);
}

/** One picture of a shared tool's module alone, in the tool's colour at a level. */
export function toolImage(colour: string, level: number, size = SIZE, azimuth = AZIMUTH): string | null {
  const boxes = toolBoxes(colour, level);
  const { centre, distance } = tileFraming(TOOL_FRAME_BOXES, 0);
  return shoot(buildBoxes(boxes), centre, distance, size, azimuth);
}

/** The whole scene as the Character view draws it: the figure on its plate with the given items. For the agent's contact sheets. */
export function sceneImage(figure: FigureId, level: number, items: readonly Box[], size = 400, plate = { plate: "#2a3340", edge: "#4fe3b0" }): string | null {
  return shoot(buildFigure(figure, level, plate, items), TARGET, cameraDistance(0.86), size, AZIMUTH);
}
