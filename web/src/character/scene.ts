import { AmbientLight, Color, DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { FigureId } from "../../../src/core/character.js";
import { themeColor } from "../theme.js";
import { reducedMotion } from "../world/animations.js";
import { tint } from "../world/things/materials.js";
import { type Built, buildFigure } from "./build.js";
import { cameraDistance, cameraOffset, FOV, TARGET } from "./framing.js";

/** The big figure on its plate. The person turns it by dragging; it also turns slowly by itself unless motion is reduced. */
export class CharacterScene {
  private readonly renderer = new WebGLRenderer({ antialias: true, alpha: true });
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
  private readonly controls: OrbitControls;
  private readonly observer: ResizeObserver;
  private built: Built | null = null;
  private key = "";
  private frame = 0;
  private running = false;
  private placed = false;

  /** The element that holds the canvas. The screen moves it into whichever page shows the figure. */
  readonly element = document.createElement("div");
  private readonly stage = this.element;

  constructor() {
    const light = new Color(themeColor("--scene-light"));
    const sun = new DirectionalLight(light, 1.1);
    sun.position.set(4, 10, 6);
    this.scene.add(new AmbientLight(light, 0.9), sun);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.stage.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...TARGET);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.rotateSpeed = 0.7;
    this.controls.minPolarAngle = 0.45;
    this.controls.maxPolarAngle = 1.5;
    this.controls.autoRotate = !reducedMotion();
    this.controls.autoRotateSpeed = 1.2;

    this.observer = new ResizeObserver(() => this.resize());
    this.element.className = "char-canvas";
    this.observer.observe(this.stage);
    this.resize();
  }

  setFigure(figure: FigureId, level: number): void {
    const key = `${figure}|${level}`;
    if (key === this.key) return;
    this.key = key;
    this.built?.group.removeFromParent();
    this.built?.dispose();
    const ground = themeColor("--scene-ground");
    this.built = buildFigure(figure, level, { plate: tint(ground, themeColor("--text"), 0.1), edge: themeColor("--accent") });
    this.scene.add(this.built.group);
    this.draw();
  }

  setRunning(on: boolean): void {
    if (on === this.running) return;
    this.running = on;
    if (on) this.frame = requestAnimationFrame(this.tick);
    else cancelAnimationFrame(this.frame);
  }

  dispose(): void {
    this.setRunning(false);
    this.observer.disconnect();
    this.controls.dispose();
    this.built?.group.removeFromParent();
    this.built?.dispose();
    this.built = null;
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly tick = (): void => {
    if (!this.running) return;
    this.controls.update();
    this.draw();
    this.frame = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    const width = this.stage.clientWidth;
    const height = this.stage.clientHeight;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = width / height;
    const distance = cameraDistance(this.camera.aspect);
    // Keep the angle the person turned to; only the distance follows the stage.
    const from = !this.placed ? new Vector3(...cameraOffset(distance)) : this.camera.position.clone().sub(this.controls.target).setLength(distance);
    this.camera.position.copy(this.controls.target).add(from);
    this.placed = true;
    this.controls.minDistance = distance * 0.55;
    this.controls.maxDistance = distance * 1.25;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.draw();
  }
}
