import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { FigureId } from "../../../src/core/character.js";
import { addFigureLights, buildFigure } from "./build.js";
import { figureBoxes } from "./figures.js";
import { AZIMUTH, cameraOffset, FOV, tileFraming } from "./framing.js";

const SIZE = 160;

/**
 * One picture of a figure, without the plate, as an image address. It draws a single frame with its own renderer and
 * frees it at once, so the Main view does not keep a second live WebGL scene. The caller keeps the result.
 */
export function figureImage(figure: FigureId, level: number, size = SIZE, azimuth = AZIMUTH): string | null {
  let renderer: WebGLRenderer | null = null;
  const built = buildFigure(figure, level, null);
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new Scene();
    addFigureLights(scene);
    scene.add(built.group);
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
    const { centre, distance } = tileFraming(figureBoxes(figure, level));
    const [dx, dy, dz] = cameraOffset(distance, azimuth);
    camera.position.set(centre[0] + dx, centre[1] + dy, centre[2] + dz);
    camera.lookAt(...centre);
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
