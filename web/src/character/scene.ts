import { type AmbientLight, BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, type MeshStandardMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { FigureId } from "../../../src/core/character.js";
import { themeColor } from "../theme.js";
import { reducedMotion } from "../world/animations.js";
import { tint } from "../world/things/materials.js";
import { AMBIENT_INTENSITY, addFigureLights, type Built, boxKey, buildFigure } from "./build.js";
import type { Box } from "./figures.js";
import { cameraDistance, cameraOffset, FOV, TARGET } from "./framing.js";
import { easeInOut, easeOutBack, flashCurve } from "./reveal.js";

type Entering = { mesh: Mesh; y: number; scale: Vector3; own: MeshStandardMaterial; shared: MeshStandardMaterial; glow: number; delay: number };
type Leaving = { mesh: Mesh; scale: Vector3 };

/** One level appearing on the figure: new parts drop in and flash, parts a big level replaces shrink away. */
type Reveal = { start: number; ms: number; big: boolean; entering: Entering[]; leaving: Leaving[]; old: Built | null; ring: Group | null };

/** What makes one drawing different from another: the figure, its level and the items on the plate. */
function sceneKey(figure: FigureId, level: number, items: readonly Box[]): string {
  let hash = 5381;
  for (const ch of items.map(boxKey).join("|")) hash = (hash * 33 + ch.charCodeAt(0)) | 0;
  return `${figure}|${level}|${items.length}|${hash}`;
}

/** Turns a figure around the middle of its feet (three x 1, z 0.5), not around the corner of the design's origin. */
function turnAround(group: Group, angle: number): void {
  const [px, pz] = [TARGET[0], TARGET[2]];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  group.rotation.set(0, angle, 0);
  group.position.set(px - (px * cos + pz * sin), 0, pz - (-px * sin + pz * cos));
}

/** The big figure on its plate. The person turns it by dragging; it also turns slowly by itself unless motion is reduced. */
export class CharacterScene {
  private readonly renderer = new WebGLRenderer({ antialias: true, alpha: true });
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
  private readonly controls: OrbitControls;
  private readonly observer: ResizeObserver;
  private readonly ambient: AmbientLight;
  private built: Built | null = null;
  private reveal: Reveal | null = null;
  private key = "";
  private frame = 0;
  private running = false;
  private placed = false;

  /** The element that holds the canvas. The screen moves it into whichever page shows the figure. */
  readonly element = document.createElement("div");
  private readonly stage = this.element;

  constructor() {
    this.ambient = addFigureLights(this.scene);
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

  private build(figure: FigureId, level: number, items: readonly Box[]): Built {
    const ground = themeColor("--scene-ground");
    return buildFigure(figure, level, { plate: tint(ground, themeColor("--text"), 0.1), edge: themeColor("--accent") }, items);
  }

  setFigure(figure: FigureId, level: number, items: readonly Box[] = []): void {
    const key = sceneKey(figure, level, items);
    if (key === this.key) return;
    this.finishReveal();
    this.key = key;
    this.built?.group.removeFromParent();
    this.built?.dispose();
    this.built = this.build(figure, level, items);
    this.scene.add(this.built.group);
    this.draw();
  }

  /** Shows the figure at a new level, or with a new item, with the new parts dropping in. A big level flashes and turns the figure once. */
  revealLevel(figure: FigureId, level: number, big: boolean, ms: number, items: readonly Box[] = []): void {
    const key = sceneKey(figure, level, items);
    if (key === this.key) return;
    this.finishReveal();
    const old = this.built;
    const next = this.build(figure, level, items);
    const oldKeys = new Set(old?.meshes.map((m) => m.key) ?? []);
    const newKeys = new Set(next.meshes.map((m) => m.key));
    const flash = new Color(themeColor("--accent") || "#ffffff");
    const fresh = next.meshes.filter((m) => !oldKeys.has(m.key));
    const entering: Entering[] = fresh.map(({ mesh, material }, i) => {
      const own = material.clone();
      if (material.emissiveIntensity === 0 || material.emissive.getHex() === 0) {
        own.emissive = flash.clone();
        own.emissiveIntensity = 0;
      }
      mesh.material = own;
      // On a big level the parts come one after another, so the change reads as a wave, not a jump.
      const delay = big ? (i / Math.max(1, fresh.length - 1)) * 0.3 : 0;
      return { mesh, y: mesh.position.y, scale: mesh.scale.clone(), own, shared: material, glow: own.emissiveIntensity, delay };
    });
    const leaving: Leaving[] = [];
    for (const m of old?.meshes ?? []) {
      if (newKeys.has(m.key)) m.mesh.visible = false;
      else leaving.push({ mesh: m.mesh, scale: m.mesh.scale.clone() });
    }
    this.key = key;
    this.built = next;
    this.scene.add(next.group);
    const ring = big ? this.makeRing(flash) : null;
    this.reveal = { start: performance.now(), ms, big, entering, leaving, old, ring };
    this.step(performance.now());
    if (!this.running) this.finishReveal();
    this.draw();
  }

  /** A thin square of light on the plate that grows and fades: the mark of a big level. */
  private makeRing(color: Color): Group {
    const ring = new Group();
    const material = new MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false });
    const geometry = new BoxGeometry(1, 1, 1);
    for (const [x, z, w, d] of [
      [0, -1.6, 3.2, 0.06],
      [0, 1.6, 3.2, 0.06],
      [-1.6, 0, 0.06, 3.2],
      [1.6, 0, 0.06, 3.2],
    ] as const) {
      const bar = new Mesh(geometry, material);
      bar.scale.set(w, 0.04, d);
      bar.position.set(x, 0.03, z);
      ring.add(bar);
    }
    ring.position.set(1, 0, 0.5);
    this.scene.add(ring);
    return ring;
  }

  private step(now: number): void {
    const r = this.reveal;
    if (!r) return;
    const t = Math.min(1, Math.max(0, (now - r.start) / r.ms));
    const drop = r.big ? 2.2 : 1.3;
    const peak = r.big ? 2.4 : 1.4;
    const fall = r.big ? 0.45 : 0.6;
    for (const e of r.entering) {
      const k = Math.min(1, Math.max(0, (t - e.delay) / fall));
      const s = 0.35 + 0.65 * easeOutBack(k);
      e.mesh.scale.set(e.scale.x * s, e.scale.y * s, e.scale.z * s);
      e.mesh.position.y = e.y + (1 - easeOutBack(k)) * drop;
      e.mesh.visible = k > 0;
      e.own.emissiveIntensity = e.glow + peak * flashCurve(t, e.delay);
    }
    const shrink = Math.min(1, t / 0.35);
    for (const l of r.leaving) {
      const s = 1 - shrink;
      l.mesh.scale.set(l.scale.x * s, l.scale.y * s, l.scale.z * s);
      l.mesh.visible = s > 0.01;
    }
    if (r.big) {
      const turn = easeInOut(t) * Math.PI * 2;
      if (this.built) turnAround(this.built.group, turn);
      if (r.old) turnAround(r.old.group, turn);
      this.ambient.intensity = AMBIENT_INTENSITY * (1 + 0.9 * Math.pow(1 - t, 3));
      if (r.ring) {
        const grow = 1 + 1.6 * easeInOut(t);
        r.ring.scale.set(grow, 1, grow);
        ((r.ring.children[0] as Mesh).material as MeshBasicMaterial).opacity = 1 - t;
      }
    }
    if (t >= 1) this.finishReveal();
  }

  /** Puts every part where it belongs and frees what the animation borrowed. Safe to call when nothing is playing. */
  private finishReveal(): void {
    const r = this.reveal;
    if (!r) return;
    this.reveal = null;
    for (const e of r.entering) {
      e.mesh.material = e.shared;
      e.mesh.position.y = e.y;
      e.mesh.scale.copy(e.scale);
      e.mesh.visible = true;
      e.own.dispose();
    }
    r.old?.group.removeFromParent();
    r.old?.dispose();
    if (this.built) turnAround(this.built.group, 0);
    this.ambient.intensity = AMBIENT_INTENSITY;
    if (r.ring) {
      r.ring.removeFromParent();
      const first = r.ring.children[0] as Mesh | undefined;
      first?.geometry.dispose();
      (first?.material as MeshBasicMaterial | undefined)?.dispose();
    }
  }

  setRunning(on: boolean): void {
    if (on === this.running) return;
    this.running = on;
    if (on) this.frame = requestAnimationFrame(this.tick);
    else {
      cancelAnimationFrame(this.frame);
      this.finishReveal();
    }
  }

  dispose(): void {
    this.setRunning(false);
    this.finishReveal();
    this.observer.disconnect();
    this.controls.dispose();
    this.built?.group.removeFromParent();
    this.built?.dispose();
    this.built = null;
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    this.step(now);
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
