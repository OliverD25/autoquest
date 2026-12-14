import { AmbientLight, Color, DirectionalLight, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { FigureId } from "../../../src/core/character.js";
import { themeColor } from "../theme.js";
import { buildFigure } from "./build.js";
import { cameraDistance, cameraOffset, FOV, TARGET } from "./framing.js";

const SIZE = 160;
/** Height of the middle of the figure itself (the framing target is lower because it centres the plate too). */
const MIDDLE = 3.3;

/**
 * One picture of a figure, without the plate, as an image address. It draws a single frame with its own renderer and
 * frees it at once, so the Main view does not keep a second live WebGL scene. The caller keeps the result.
 */
export function figureImage(figure: FigureId, level: number): string | null {
  let renderer: WebGLRenderer | null = null;
  const built = buildFigure(figure, level, null);
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new Scene();
    const light = new Color(themeColor("--scene-light"));
    const sun = new DirectionalLight(light, 1.1);
    sun.position.set(4, 10, 6);
    scene.add(new AmbientLight(light, 0.9), sun, built.group);
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
    // Without the plate the figure is narrower than the stage the framing is made for, so come a little closer.
    const distance = cameraDistance(1) * 0.8;
    const [dx, dy, dz] = cameraOffset(distance);
    camera.position.set(TARGET[0] + dx, MIDDLE + dy, TARGET[2] + dz);
    camera.lookAt(TARGET[0], MIDDLE, TARGET[2]);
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
