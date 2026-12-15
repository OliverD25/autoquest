import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Group,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OrthographicCamera,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { themeColor } from "../theme.js";
import { MapMover } from "./camera-pan.js";
import { isClick } from "./camera-math.js";
import { endGrow, growFrom, reducedMotion, startGrow, stepGrow, xpPop, type Grow } from "./animations.js";
import type { Change } from "../changes.js";
import { ExtrasLayer, type ExtraHost } from "./extras-layer.js";
import { extrasMode } from "./extras-mode.js";
import { fitScale } from "./fit.js";
import { easeInOut, fitExtents, LIFE, type Focus } from "./focus.js";
import { FOOTPRINT, type District, type Road } from "./layout.js";
import { LinksLayer } from "./links.js";
import { MarksLayer } from "./marks.js";
import type { Minimap } from "./minimap.js";
import { groupColour } from "./palette.js";
import type { ProjectModel, WorldModel } from "./model.js";
import type { GrowThing, ThingInput } from "./things/contract.js";
import { thingFor } from "./things/index.js";
import { lineMaterial, shareGeometry, solidMaterial } from "./things/materials.js";

const FRUSTUM = 30;
const MOVE_SECONDS = 0.6;
const CAMERA_OFFSET = new Vector3(1, 0.8, 1).normalize().multiplyScalar(90);
const LABEL_ROOM = 1.2;
const LABEL_HALF = 2.2;
const FOOT_HALF = FOOTPRINT / 2;
const LABEL_GAP = 2;
const TRAFFIC_PER_ROAD = 3;

const unitBox = shareGeometry(new BoxGeometry(1, 1, 1));
const unitEdges = shareGeometry(new EdgesGeometry(unitBox));
const trafficBall = shareGeometry(new SphereGeometry(0.14, 8, 6));
const proxyMaterial = new MeshBasicMaterial({ visible: false });

export type SceneEvents = { onPickGroup: (groupId: string) => void; onPickProject: (projectId: string) => void; onExtras: (changes: Change[]) => void };

type Placed = ExtraHost & { holder: Group; proxy: Mesh; tag: CSS2DObject; thing: GrowThing; key: string; height: number; grow: Grow | null };
type DistrictLabel = { tag: CSS2DObject; world: Vector3 };
type Rect = { x0: number; y0: number; x1: number; y1: number };
type Traffic = { mesh: Mesh; road: Road; offset: number; speed: number };
type Move = { start: number; fromTarget: Vector3; toTarget: Vector3; fromZoom: number; toZoom: number };

function hex(color: Color): string {
  return `#${color.getHexString()}`;
}

function label(text: string, className: string, onClick: () => void): CSS2DObject {
  const div = document.createElement("div");
  div.className = `world-label ${className}`;
  div.textContent = text;
  div.addEventListener("click", onClick);
  return new CSS2DObject(div);
}

export class WorldScene {
  private readonly renderer = new WebGLRenderer({ antialias: true });
  private readonly labels = new CSS2DRenderer();
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-FRUSTUM / 2, FRUSTUM / 2, FRUSTUM / 2, -FRUSTUM / 2, 0.1, 600);
  private readonly controls: OrbitControls;
  private readonly raycaster = new Raycaster();
  private readonly districtsGroup = new Group();
  private readonly thingsGroup = new Group();
  private placed = new Map<string, Placed>();
  private readonly links = new LinksLayer();
  private readonly marks = new MarksLayer();
  private readonly mover: MapMover;
  private readonly extras = new ExtrasLayer(extrasMode(), (changes) => this.events.onExtras(changes));
  private pickables: Object3D[] = [];
  private traffic: Traffic[] = [];
  private districtLabels: DistrictLabel[] = [];
  private declutterKey = "";
  private readonly sizes = new Map<HTMLElement, { w: number; h: number }>();
  private model: WorldModel | null = null;
  private layoutKey = "";
  private focus: Focus = LIFE;
  private move: Move | null = null;
  private frame = 0;
  private running = false;
  private down: { x: number; y: number } | null = null;
  private inset = 0;
  private readonly observer: ResizeObserver;

  constructor(
    private readonly stage: HTMLElement,
    private readonly events: SceneEvents,
    minimap: Minimap | null = null,
  ) {
    this.scene.background = new Color(themeColor("--bg"));
    this.scene.add(new AmbientLight(new Color(themeColor("--scene-light")), 0.9), this.districtsGroup, this.thingsGroup, this.links.group, this.marks.group);
    const sun = new DirectionalLight(new Color(themeColor("--scene-light")), 1.1);
    sun.position.set(30, 60, 20);
    this.scene.add(sun);

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    stage.appendChild(this.renderer.domElement);
    this.labels.domElement.className = "world-labels";
    stage.appendChild(this.labels.domElement);

    this.camera.position.copy(CAMERA_OFFSET);
    this.camera.lookAt(0, 0, 0);
    this.controls = new OrbitControls(this.camera, stage);
    this.controls.enableDamping = true;
    this.controls.rotateSpeed = 0.6;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.35;

    this.mover = new MapMover({
      stage,
      canvas: this.renderer.domElement,
      camera: this.camera,
      controls: this.controls,
      minimap,
      frustum: FRUSTUM,
      pickAt: (x, y) => this.pickAt(x, y)?.kind ?? null,
      glide: (target) => this.glideTo(target),
      stopMove: () => (this.move = null),
    });
    stage.addEventListener("pointerdown", this.onDown);
    stage.addEventListener("pointerup", this.onUp);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(stage);
    this.resize();
  }

  setRunning(on: boolean): void {
    if (on === this.running) return;
    this.running = on;
    if (on) this.frame = requestAnimationFrame(this.tick);
    else cancelAnimationFrame(this.frame);
  }

  setModel(model: WorldModel): void {
    this.model = model;
    const key = JSON.stringify([model.layout, [...model.dimGroups]]);
    const layoutChanged = key !== this.layoutKey;
    if (layoutChanged) {
      this.layoutKey = key;
      this.buildDistricts(model);
    }
    this.syncThings(model);
    this.marks.set(model.projects, this.placed);
    this.links.set(model.links, model.layout);
    this.mover.setLayout(model.layout);
    this.declutterKey = "";
    this.stage.dataset.crowd = model.layout.slots.length > 12 ? "yes" : "no";
    this.applyLimits();
    const valid = this.validFocus(this.focus);
    if (layoutChanged || valid !== this.focus) this.focusOn(valid, false);
  }

  /** Height at the bottom that something else covers (the phone's project sheet): the picture is framed in what is left. */
  setBottomInset(pixels: number): void {
    const next = Math.max(0, Math.round(pixels));
    if (next === this.inset) return;
    this.inset = next;
    this.resize();
  }

  /** A "+N XP" label floats up from the project's thing. Nothing happens while the screen is hidden or motion is reduced. */
  popXp(projectId: string, amount: number): void {
    const placed = this.placed.get(projectId);
    if (placed && this.animates()) xpPop(placed.holder, placed.height, amount);
  }

  private animates(): boolean {
    return this.running && !reducedMotion();
  }

  focusOn(focus: Focus, animate = true): void {
    this.focus = focus;
    this.stage.dataset.level = focus.level;
    const { target, zoom } = this.framing(focus);
    if (!animate) {
      this.move = null;
      this.setView(target, zoom);
      return;
    }
    this.move = { start: performance.now() / 1000, fromTarget: this.controls.target.clone(), toTarget: target, fromZoom: this.camera.zoom, toZoom: zoom };
    if (!this.running) this.finishMove();
  }

  /** The map mover, for the World screen's keys. */
  get map(): MapMover {
    return this.mover;
  }

  /** The view centre glides to this target and keeps the zoom it is heading for. */
  private glideTo(target: Vector3): void {
    this.move = { start: performance.now() / 1000, fromTarget: this.controls.target.clone(), toTarget: target, fromZoom: this.camera.zoom, toZoom: this.move?.toZoom ?? this.camera.zoom };
    if (!this.running) this.finishMove();
  }

  dispose(): void {
    this.setRunning(false);
    this.mover.dispose();
    this.observer.disconnect();
    this.stage.removeEventListener("pointerdown", this.onDown);
    this.stage.removeEventListener("pointerup", this.onUp);
    this.controls.dispose();
    this.clearThings();
    this.links.dispose();
    this.marks.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.domElement.remove();
  }

  private validFocus(focus: Focus): Focus {
    const layout = this.model?.layout;
    if (!layout || focus.level === "life") return LIFE;
    if (!layout.districts.some((d) => d.id === focus.groupId)) return LIFE;
    if (focus.level === "project" && !layout.slots.some((s) => s.projectId === focus.projectId)) return { level: "group", groupId: focus.groupId };
    return focus;
  }

  /** Camera target and zoom that put everything the focus shows (plates, real tower heights, labels) in view. */
  private framing(focus: Focus): { target: Vector3; zoom: number } {
    const points = this.focusPoints(focus);
    this.camera.updateMatrixWorld();
    const right = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const origin = this.controls.target;
    let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of points) {
      const d = p.clone().sub(origin);
      const x = d.dot(right);
      const y = d.dot(up);
      [minX, maxX, minY, maxY] = [Math.min(minX, x), Math.max(maxX, x), Math.min(minY, y), Math.max(maxY, y)];
    }
    if (points.length === 0) return { target: origin.clone(), zoom: 1 };
    const target = origin.clone().addScaledVector(right, (minX + maxX) / 2).addScaledVector(up, (minY + maxY) / 2);
    const usable = this.stage.clientHeight > 0 ? Math.max(0.3, (this.stage.clientHeight - this.inset) / this.stage.clientHeight) : 1;
    return { target, zoom: fitExtents((maxX - minX) / 2, (maxY - minY) / 2 / usable, this.aspect(), FRUSTUM) };
  }

  private focusPoints(focus: Focus): Vector3[] {
    const layout = this.model?.layout;
    if (!layout) return [];
    const points: Vector3[] = [];
    const addThing = (id: string, x: number, z: number) => {
      const height = this.placed.get(id)?.height ?? 4;
      const top = height + LABEL_ROOM;
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        points.push(new Vector3(x + dx * FOOT_HALF, 0, z + dz * FOOT_HALF), new Vector3(x + dx * LABEL_HALF, top, z + dz * LABEL_HALF));
      }
    };
    const addDistrict = (d: District) => {
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) points.push(new Vector3(d.x + (dx * d.width) / 2, 0, d.z + (dz * d.depth) / 2));
      points.push(new Vector3(d.x - LABEL_HALF, 0.2, d.z + d.depth / 2 + 0.3), new Vector3(d.x + LABEL_HALF, 0.2, d.z + d.depth / 2 + 0.3));
      for (const s of layout.slots) if (s.groupId === d.id) addThing(s.projectId, s.x, s.z);
    };
    if (focus.level === "project") {
      const slot = layout.slots.find((s) => s.projectId === focus.projectId);
      if (slot) addThing(slot.projectId, slot.x, slot.z);
    } else if (focus.level === "group") {
      const d = layout.districts.find((x) => x.id === focus.groupId);
      if (d) addDistrict(d);
    } else {
      layout.districts.forEach(addDistrict);
    }
    return points;
  }

  private aspect(): number {
    const { clientWidth, clientHeight } = this.stage;
    return clientHeight > 0 ? clientWidth / clientHeight : 1;
  }

  private applyLimits(): void {
    if (!this.model || this.stage.clientWidth === 0) return;
    const life = this.framing(LIFE).zoom;
    this.controls.minZoom = life * 0.4;
    this.controls.maxZoom = Math.max(life * 16, 4);
  }

  private setView(target: Vector3, zoom: number): void {
    this.camera.position.add(target.clone().sub(this.controls.target));
    this.controls.target.copy(target);
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  private finishMove(): void {
    if (!this.move) return;
    this.setView(this.move.toTarget, this.move.toZoom);
    this.move = null;
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.stage;
    if (w === 0 || h === 0) return;
    const aspect = w / h;
    this.camera.left = (-FRUSTUM / 2) * aspect;
    this.camera.right = (FRUSTUM / 2) * aspect;
    this.camera.top = FRUSTUM / 2;
    this.camera.bottom = -FRUSTUM / 2;
    if (this.inset > 0) this.camera.setViewOffset(w, h, 0, this.inset / 2, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labels.setSize(w, h);
    this.applyLimits();
    if (!this.move) this.focusOn(this.focus, false);
  }

  private readonly tick = (): void => {
    if (!this.running) return;
    this.frame = requestAnimationFrame(this.tick);
    const t = performance.now() / 1000;
    if (this.move) {
      const k = easeInOut((t - this.move.start) / MOVE_SECONDS);
      this.setView(this.move.fromTarget.clone().lerp(this.move.toTarget, k), this.move.fromZoom + (this.move.toZoom - this.move.fromZoom) * k);
      if (k >= 1) this.move = null;
    } else {
      this.controls.update();
    }
    this.mover.step(t);
    for (const p of this.placed.values()) {
      p.thing.update?.(p.object, p.input, t);
      if (p.grow && !stepGrow(p.grow, p.thing, p.object, t)) p.grow = null;
    }
    this.extras.step(this.placed.values(), t, reducedMotion(), (id) => this.glowThing(id, t));
    this.links.step(t, reducedMotion());
    this.marks.step(t, reducedMotion());
    for (const tr of this.traffic) {
      const [a, b] = tr.road.points;
      const f = (t * tr.speed + tr.offset) % 1;
      tr.mesh.position.set(a.x + (b.x - a.x) * f, 0.3, a.z + (b.z - a.z) * f);
    }
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
    this.declutter();
  };

  /** Labels that overlap on the screen: the one for the lower level moves up by its own height. */
  private declutter(): void {
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    const key = [...this.camera.matrixWorld.elements, this.camera.zoom, w, h].join(",");
    if (key === this.declutterKey || w === 0 || h === 0) return;
    if (this.stage.dataset.crowd === "yes" && this.stage.dataset.level === "life") {
      this.declutterKey = key;
      return;
    }
    const rectOf = (tag: CSS2DObject, world: Vector3, lift: number): Rect | null => {
      const el = tag.element;
      let size = this.sizes.get(el);
      if (!size && el.offsetWidth > 0) this.sizes.set(el, (size = { w: el.offsetWidth, h: el.offsetHeight }));
      if (!size) return null;
      const v = world.clone().project(this.camera);
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h - lift;
      return { x0: x - size.w / 2, x1: x + size.w / 2, y0: y - size.h / 2, y1: y + size.h / 2 };
    };
    const hit = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    const taken: Rect[] = [];
    for (const d of this.districtLabels) {
      const r = rectOf(d.tag, d.world, 0);
      if (r) taken.push(r);
    }
    const order = [...this.placed.values()].sort((a, b) => b.input.level - a.input.level);
    let complete = true;
    for (const p of order) {
      const world = p.holder.position.clone().add(p.tag.position);
      let lift = 0;
      let r = rectOf(p.tag, world, lift);
      if (!r) {
        complete = false;
        continue;
      }
      for (let i = 0; i < 6 && taken.some((t) => r && hit(r, t)); i++) {
        lift += r.y1 - r.y0 + LABEL_GAP;
        r = rectOf(p.tag, world, lift);
        if (!r) break;
      }
      p.tag.element.style.marginTop = `${-lift}px`;
      if (r) taken.push(r);
    }
    if (complete) this.declutterKey = key;
  }

  private readonly onDown = (event: PointerEvent): void => {
    this.down = { x: event.clientX, y: event.clientY };
  };

  private readonly onUp = (event: PointerEvent): void => {
    const start = this.down;
    this.down = null;
    // Only a plain left click (or a tap) opens a thing: the right button turns the map.
    if (!start || event.button !== 0 || !isClick(start, { x: event.clientX, y: event.clientY })) return;
    const pick = this.pickAt(event.clientX, event.clientY);
    if (!pick) return;
    if (pick.kind === "group") this.events.onPickGroup(pick.id);
    else this.events.onPickProject(pick.id);
  };

  private pickAt(clientX: number, clientY: number): { kind: "group" | "project"; id: string } | undefined {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), this.camera);
    return this.raycaster.intersectObjects(this.pickables, false)[0]?.object.userData.pick as { kind: "group" | "project"; id: string } | undefined;
  }

  private clearThings(): void {
    for (const p of this.placed.values()) this.removePlaced(p);
    this.placed.clear();
  }

  private glowThing(id: string, now: number): void {
    const p = this.placed.get(id);
    if (p && !p.grow) p.grow = startGrow(p.holder, p.thing.footprint, p.height, 1, now);
  }

  private removePlaced(p: Placed): void {
    if (p.grow) endGrow(p.grow);
    // Removing a parent does not fire "removed" on its children, so the label's element would stay on the page.
    p.tag.element.remove();
    p.holder.removeFromParent();
    this.pickables = this.pickables.filter((o) => o !== p.proxy);
    p.holder.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
      (o as { dispose?: () => void }).dispose?.();
    });
  }

  private buildDistricts(model: WorldModel): void {
    for (const child of [...this.districtsGroup.children]) {
      child.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
        if (o instanceof CSS2DObject) o.element.remove();
      });
      child.removeFromParent();
    }
    this.pickables = this.pickables.filter((o) => o.userData.pick?.kind !== "group");
    const ground = new Color(themeColor("--scene-ground"));
    const rust = new Color(themeColor("--rust"));
    for (const d of model.layout.districts) this.addDistrict(d, ground, rust, model.dimGroups.has(d.id));
    this.traffic = [];
    this.districtLabels = [];
    for (const road of model.layout.roads) this.addRoad(road, model);
  }

  private addDistrict(d: District, ground: Color, rust: Color, dim: boolean): void {
    const colour = new Color(groupColour(d.colorIndex));
    if (dim) colour.lerp(rust, 0.8);
    const plate = new Mesh(unitBox, solidMaterial(hex(ground.clone().lerp(colour, dim ? 0.05 : 0.14))));
    plate.scale.set(d.width, 0.3, d.depth);
    plate.position.set(d.x, -0.15, d.z);
    plate.userData.pick = { kind: "group", id: d.id };
    const edges = new LineSegments(unitEdges, lineMaterial(hex(colour), dim ? 0.5 : 1));
    edges.scale.copy(plate.scale);
    edges.position.copy(plate.position);
    const tag = label(`${d.name} · LEVEL ${d.level}${d.empty ? " · empty" : ""}`, dim ? "group dim" : "group", () => this.events.onPickGroup(d.id));
    tag.position.set(d.x, 0.2, d.z + d.depth / 2);
    this.districtsGroup.add(plate, edges, tag);
    this.districtLabels.push({ tag, world: tag.position.clone() });
    this.pickables.push(plate);
  }

  private addRoad(road: Road, model: WorldModel): void {
    const [a, b] = road.points;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const bed = new Mesh(unitBox, solidMaterial(themeColor("--line")));
    bed.scale.set(Math.abs(b.x - a.x) || 1.1, 0.1, Math.abs(b.z - a.z) || 1.1);
    bed.position.set((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2);
    this.districtsGroup.add(bed);
    const district = model.layout.districts.find((d) => d.id === road.from);
    const light = new MeshBasicMaterial({ color: new Color(groupColour(district?.colorIndex ?? 0)) });
    for (let i = 0; i < TRAFFIC_PER_ROAD; i++) {
      const mesh = new Mesh(trafficBall, light);
      this.districtsGroup.add(mesh);
      this.traffic.push({ mesh, road, offset: i / TRAFFIC_PER_ROAD, speed: 4 / Math.max(length, 8) });
    }
  }

  private syncThings(model: WorldModel): void {
    const slots = new Map(model.layout.slots.map((s) => [s.projectId, s]));
    for (const [id, placed] of [...this.placed]) {
      if (!slots.has(id) || !model.projects.has(id)) {
        this.removePlaced(placed);
        this.placed.delete(id);
        this.extras.forget(id);
      }
    }
    for (const slot of model.layout.slots) {
      const project = model.projects.get(slot.projectId);
      const district = model.layout.districts.find((d) => d.id === slot.groupId);
      if (!project || !district) continue;
      const input: ThingInput = { ...project.base, colour: groupColour(district.colorIndex) };
      const thing = thingFor(project.grows);
      const key = `${thing.id}|${JSON.stringify(input)}|${project.name}`;
      let placed = this.placed.get(project.id);
      if (!placed || placed.key !== key) {
        const previous = placed;
        if (previous) this.removePlaced(previous);
        placed = this.buildPlaced(project, thing, input, key);
        if (previous && input.level > previous.input.level && this.animates()) {
          placed.grow = startGrow(placed.holder, thing.footprint, placed.height, growFrom(previous.height, placed.height), performance.now() / 1000);
        }
        this.placed.set(project.id, placed);
      }
      placed.holder.position.set(slot.x, 0, slot.z);
    }
  }

  private buildPlaced(project: ProjectModel, thing: GrowThing, input: ThingInput, key: string): Placed {
    const object = thing.build(input);
    const naturalHeight = (object.userData.height as number | undefined) ?? 4;
    const fit = fitScale(input.level, (object.userData.width as number | undefined) ?? thing.footprint, naturalHeight, thing.heightShare, thing.widthShare);
    const height = naturalHeight * fit.up;
    const holder = new Group();
    const fitted = new Group();
    fitted.scale.set(fit.across, fit.up, fit.across);
    fitted.add(object);
    holder.add(fitted);
    const proxy = new Mesh(unitBox, proxyMaterial);
    proxy.scale.set(thing.footprint, height, thing.footprint);
    proxy.position.y = height / 2;
    proxy.userData.pick = { kind: "project", id: project.id };
    const tag = label(`${project.name} L${project.base.level}`, project.rusty ? "project rusty" : "project", () => this.events.onPickProject(project.id));
    tag.position.set(0, height + 0.8, 0);
    holder.add(proxy, tag);
    this.thingsGroup.add(holder);
    this.pickables.push(proxy);
    const placed: Placed = {
      id: project.id,
      name: project.name,
      kind: thing.id,
      holder,
      object,
      proxy,
      tag,
      thing,
      input,
      key,
      height,
      grow: null,
      get growing() {
        return this.grow !== null;
      },
    };
    this.extras.attach(placed);
    return placed;
  }
}
