import { MOUSE, OrthographicCamera, Raycaster, TOUCH, Vector2, Vector3 } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { groupColour } from "./palette.js";
import {
  clampGround,
  EdgeTimer,
  edgeDirection,
  groundHit,
  groundStep,
  heading,
  isClick,
  isMoveKey,
  keyInput,
  panShift,
  turnAround,
  viewBounds,
  type Bounds,
  type Ground,
} from "./camera-math.js";
import { isDemo } from "./extras-mode.js";
import type { WorldLayout } from "./layout.js";
import type { Minimap } from "./minimap.js";

/** Share of the view height the map moves per second with a key or at the edge, and the turn speed of Q and E. */
const MOVE_SPEED = 0.6;
const TURN_SPEED = 1.6;

export type MoverHost = {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  camera: OrthographicCamera;
  controls: OrbitControls;
  minimap: Minimap | null;
  frustum: number;
  /** What a click at this point of the page would open, or null for the bare floor. */
  pickAt: (clientX: number, clientY: number) => "group" | "project" | null;
  /** Glide the view centre to this target with the scene's own animation. */
  glide: (target: Vector3) => void;
  /** Stop a running programmatic animation: the user took over. */
  stopMove: () => void;
};

type Press = { x: number; y: number; grab: Ground | null; panning: boolean };
type Pointer = { x: number; y: number; overControl: boolean };

/**
 * Moving the map like a strategy game: left drag moves the ground under the pointer, right drag turns, the wheel zooms toward
 * the pointer, keys move and turn, a double click glides, the pointer at the stage edge scrolls (on the World screen only), and
 * the view centre stays near the plates. It also keeps the overview map in step with the camera.
 */
export class MapMover {
  private readonly raycaster = new Raycaster();
  private readonly held = new Set<string>();
  private readonly edge = new EdgeTimer();
  private press: Press | null = null;
  private pointer: Pointer | null = null;
  private layout: WorldLayout | null = null;
  private bounds: Bounds | null = null;
  private overviewKey = "";
  private last = 0;

  constructor(private readonly host: MoverHost) {
    const { controls, stage } = host;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.zoomToCursor = true;
    controls.mouseButtons = { LEFT: null, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE };
    controls.touches = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE };
    controls.addEventListener("start", host.stopMove);
    stage.addEventListener("pointerdown", this.onDown);
    stage.addEventListener("pointermove", this.onMove);
    stage.addEventListener("pointerup", this.onUp);
    stage.addEventListener("pointercancel", this.onUp);
    stage.addEventListener("pointerleave", this.onLeave);
    stage.addEventListener("dblclick", this.onDouble);
    stage.addEventListener("contextmenu", this.onMenu);
    window.addEventListener("blur", this.onBlur);
    if (isDemo()) (window as unknown as { __aqWorld?: unknown }).__aqWorld = this.probe();
  }

  setLayout(layout: WorldLayout): void {
    this.layout = layout;
    this.bounds = viewBounds(layout.districts.map((d) => ({ x0: d.x - d.width / 2, z0: d.z - d.depth / 2, x1: d.x + d.width / 2, z1: d.z + d.depth / 2 })));
    this.overviewKey = "";
  }

  /** Handles a key of the World screen. True when the key moves the map, so the page should not scroll. */
  keyDown(code: string): boolean {
    if (!isMoveKey(code)) return false;
    this.held.add(code);
    return true;
  }

  keyUp(code: string): void {
    this.held.delete(code);
  }

  clearKeys(): void {
    this.held.clear();
  }

  /** Moves the view centre to this ground point at once (the overview map). */
  jumpTo(to: Ground): void {
    const centre = this.centre();
    if (!centre) return;
    this.host.stopMove();
    this.translate(panShift(to, centre));
    this.clamp();
  }

  /** Runs once a frame, after the orbit controls: keys, edge scrolling, the bounds and the overview. */
  step(now: number): void {
    const dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    const input = keyInput(this.held);
    const edge = this.edgeInput(now);
    const forward = input.forward || edge?.forward || 0;
    const right = input.right || edge?.right || 0;
    if (forward !== 0 || right !== 0 || input.turn !== 0) this.host.stopMove();
    const { camera, controls } = this.host;
    if (forward !== 0 || right !== 0) {
      camera.updateMatrixWorld();
      const axes = heading(new Vector3(0, 0, -1).transformDirection(camera.matrixWorld), new Vector3().setFromMatrixColumn(camera.matrixWorld, 0));
      this.translate(groundStep(axes, { forward, right }, (this.host.frustum / camera.zoom) * MOVE_SPEED * dt));
    }
    if (input.turn !== 0) {
      const p = turnAround(camera.position, controls.target, input.turn * TURN_SPEED * dt);
      camera.position.set(p.x, p.y, p.z);
      camera.lookAt(controls.target);
    }
    this.clamp();
    this.drawOverview();
  }

  private edgeInput(now: number): { forward: number; right: number } | null {
    const p = this.pointer;
    const full = this.host.stage.closest(".world-full") !== null;
    if (!full || !p || p.overControl || this.press) {
      this.edge.reset();
      return null;
    }
    return this.edge.update(edgeDirection(p.x, p.y, this.host.stage.clientWidth, this.host.stage.clientHeight), now);
  }

  private groundAt(clientX: number, clientY: number): Ground | null {
    const rect = this.host.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return this.groundNdc(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  }

  private groundNdc(x: number, y: number): Ground | null {
    this.host.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(new Vector2(x, y), this.host.camera);
    return groundHit({ origin: this.raycaster.ray.origin, dir: this.raycaster.ray.direction });
  }

  private centre(): Ground | null {
    return this.groundNdc(0, 0);
  }

  private translate(shift: Ground): void {
    if (shift.x === 0 && shift.z === 0) return;
    const { camera, controls } = this.host;
    camera.position.x += shift.x;
    camera.position.z += shift.z;
    controls.target.x += shift.x;
    controls.target.z += shift.z;
    camera.updateMatrixWorld();
  }

  /** Keeps the ground point in the middle of the view inside the bounds. The orbit target itself may sit above the ground on the line of sight, so it is not what is clamped. */
  private clamp(): void {
    const centre = this.centre();
    if (!this.bounds || !centre) return;
    const c = clampGround(centre, this.bounds);
    this.translate({ x: c.x - centre.x, z: c.z - centre.z });
  }

  private drawOverview(): void {
    const { minimap, camera, stage } = this.host;
    if (!minimap || !this.layout || !this.bounds || !minimap.shown) return;
    const key = [...camera.matrixWorld.elements, camera.zoom, stage.clientWidth, stage.clientHeight, minimap.element.clientWidth].join(",");
    if (key === this.overviewKey) return;
    this.overviewKey = key;
    const frame = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => this.groundNdc(x ?? 0, y ?? 0)).filter((g): g is Ground => g !== null);
    minimap.draw({
      bounds: this.bounds,
      plates: this.layout.districts.map((d) => ({ x0: d.x - d.width / 2, z0: d.z - d.depth / 2, x1: d.x + d.width / 2, z1: d.z + d.depth / 2, colour: groupColour(d.colorIndex) })),
      buildings: this.layout.slots.map((s) => ({ x: s.x, z: s.z })),
      frame,
    });
  }

  private readonly onDown = (event: PointerEvent): void => {
    this.press = null;
    if (event.button !== 0 || event.pointerType === "touch" || (event.target as Element | null)?.closest?.(".world-label")) return;
    this.press = { x: event.clientX, y: event.clientY, grab: this.groundAt(event.clientX, event.clientY), panning: false };
  };

  private readonly onMove = (event: PointerEvent): void => {
    const rect = this.host.stage.getBoundingClientRect();
    this.pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top, overControl: !!(event.target as Element | null)?.closest?.(".world-label") };
    const press = this.press;
    if (!press || !press.grab) return;
    if (!press.panning) {
      if (isClick(press, { x: event.clientX, y: event.clientY })) return;
      press.panning = true;
      this.host.stopMove();
    }
    const under = this.groundAt(event.clientX, event.clientY);
    if (!under) return;
    this.translate(panShift(press.grab, under));
    this.clamp();
  };

  private readonly onUp = (): void => {
    this.press = null;
  };

  private readonly onLeave = (): void => {
    this.pointer = null;
    this.edge.reset();
  };

  private readonly onBlur = (): void => {
    this.pointer = null;
    this.press = null;
    this.held.clear();
    this.edge.reset();
  };

  private readonly onMenu = (event: Event): void => event.preventDefault();

  private readonly onDouble = (event: MouseEvent): void => {
    if ((event.target as Element | null)?.closest?.(".world-label")) return;
    if (this.host.pickAt(event.clientX, event.clientY) === "project") return;
    const at = this.groundAt(event.clientX, event.clientY);
    const centre = this.centre();
    if (!at || !centre) return;
    const to = this.bounds ? clampGround(at, this.bounds) : at;
    this.host.glide(this.host.controls.target.clone().add(new Vector3(to.x - centre.x, 0, to.z - centre.z)));
  };

  /** Read-only hooks for browser checks of the demo: the view, and where a project's thing is on the page. */
  private probe() {
    return {
      view: () => {
        const t = this.host.controls.target;
        return { x: t.x, z: t.z, zoom: this.host.camera.zoom, azimuth: this.host.controls.getAzimuthalAngle(), centre: this.centre(), bounds: this.bounds };
      },
      groundAt: (clientX: number, clientY: number) => this.groundAt(clientX, clientY),
      screenOf: (projectId: string) => {
        const slot = this.layout?.slots.find((s) => s.projectId === projectId);
        if (!slot) return null;
        const v = new Vector3(slot.x, 1, slot.z).project(this.host.camera);
        const rect = this.host.canvas.getBoundingClientRect();
        return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
      },
    };
  }

  dispose(): void {
    const { controls, stage } = this.host;
    controls.removeEventListener("start", this.host.stopMove);
    stage.removeEventListener("pointerdown", this.onDown);
    stage.removeEventListener("pointermove", this.onMove);
    stage.removeEventListener("pointerup", this.onUp);
    stage.removeEventListener("pointercancel", this.onUp);
    stage.removeEventListener("pointerleave", this.onLeave);
    stage.removeEventListener("dblclick", this.onDouble);
    stage.removeEventListener("contextmenu", this.onMenu);
    window.removeEventListener("blur", this.onBlur);
  }
}
