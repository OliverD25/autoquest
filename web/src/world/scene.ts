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
import { easeInOut, fitZoom, LIFE, type Focus } from "./focus.js";
import type { District, Road } from "./layout.js";
import { groupColour } from "./palette.js";
import type { ProjectModel, WorldModel } from "./model.js";
import type { GrowThing, ThingInput } from "./things/contract.js";
import { thingFor } from "./things/index.js";
import { lineMaterial, shareGeometry, solidMaterial } from "./things/materials.js";

const FRUSTUM = 30;
const MOVE_SECONDS = 0.6;
const CAMERA_OFFSET = new Vector3(1, 0.8, 1).normalize().multiplyScalar(90);
const CLICK_DISTANCE = 5;
const TRAFFIC_PER_ROAD = 3;

const unitBox = shareGeometry(new BoxGeometry(1, 1, 1));
const unitEdges = shareGeometry(new EdgesGeometry(unitBox));
const trafficBall = shareGeometry(new SphereGeometry(0.14, 8, 6));
const proxyMaterial = new MeshBasicMaterial({ visible: false });

export type SceneEvents = { onPickGroup: (groupId: string) => void; onPickProject: (projectId: string) => void };

type Placed = { holder: Group; object: Object3D; proxy: Mesh; thing: GrowThing; input: ThingInput; key: string; height: number };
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
  private pickables: Object3D[] = [];
  private traffic: Traffic[] = [];
  private model: WorldModel | null = null;
  private layoutKey = "";
  private focus: Focus = LIFE;
  private move: Move | null = null;
  private frame = 0;
  private running = false;
  private down: { x: number; y: number } | null = null;
  private readonly observer: ResizeObserver;

  constructor(
    private readonly stage: HTMLElement,
    private readonly events: SceneEvents,
  ) {
    this.scene.background = new Color(themeColor("--bg"));
    this.scene.add(new AmbientLight(new Color(themeColor("--text")), 0.9), this.districtsGroup, this.thingsGroup);
    const sun = new DirectionalLight(new Color(themeColor("--text")), 1.1);
    sun.position.set(30, 60, 20);
    this.scene.add(sun);

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    stage.appendChild(this.renderer.domElement);
    this.labels.domElement.className = "world-labels";
    stage.appendChild(this.labels.domElement);

    this.camera.position.copy(CAMERA_OFFSET);
    this.controls = new OrbitControls(this.camera, stage);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.rotateSpeed = 0.6;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.35;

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
    this.stage.dataset.crowd = model.layout.slots.length > 12 ? "yes" : "no";
    this.applyLimits();
    const valid = this.validFocus(this.focus);
    if (layoutChanged || valid !== this.focus) this.focusOn(valid, false);
  }

  focusOn(focus: Focus, animate = true): void {
    this.focus = focus;
    this.stage.dataset.level = focus.level;
    const { target, radius } = this.focusBox(focus);
    const zoom = fitZoom(radius, this.aspect(), FRUSTUM);
    if (!animate) {
      this.move = null;
      this.setView(target, zoom);
      return;
    }
    this.move = { start: performance.now() / 1000, fromTarget: this.controls.target.clone(), toTarget: target, fromZoom: this.camera.zoom, toZoom: zoom };
    if (!this.running) this.finishMove();
  }

  dispose(): void {
    this.setRunning(false);
    this.observer.disconnect();
    this.stage.removeEventListener("pointerdown", this.onDown);
    this.stage.removeEventListener("pointerup", this.onUp);
    this.controls.dispose();
    this.clearThings();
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

  private focusBox(focus: Focus): { target: Vector3; radius: number } {
    const layout = this.model?.layout;
    if (!layout) return { target: new Vector3(), radius: 10 };
    if (focus.level === "group") {
      const d = layout.districts.find((x) => x.id === focus.groupId);
      if (d) return { target: new Vector3(d.x, 1.5, d.z), radius: Math.max(d.width, d.depth) / 2 + 1 };
    }
    if (focus.level === "project") {
      const slot = layout.slots.find((s) => s.projectId === focus.projectId);
      const height = this.placed.get(focus.projectId)?.height ?? 4;
      if (slot) return { target: new Vector3(slot.x, Math.min(height / 2, 6), slot.z), radius: Math.max(3.4, height * 0.55) };
    }
    return { target: new Vector3(layout.center.x, 1.5, layout.center.z), radius: layout.radius + 2 };
  }

  private aspect(): number {
    const { clientWidth, clientHeight } = this.stage;
    return clientHeight > 0 ? clientWidth / clientHeight : 1;
  }

  private applyLimits(): void {
    const layout = this.model?.layout;
    if (!layout) return;
    this.controls.minZoom = fitZoom(layout.radius + 2, this.aspect(), FRUSTUM) * 0.5;
    this.controls.maxZoom = fitZoom(3, this.aspect(), FRUSTUM) * 1.6;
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
    for (const p of this.placed.values()) p.thing.update?.(p.object, p.input, t);
    for (const tr of this.traffic) {
      const [a, b] = tr.road.points;
      const f = (t * tr.speed + tr.offset) % 1;
      tr.mesh.position.set(a.x + (b.x - a.x) * f, 0.3, a.z + (b.z - a.z) * f);
    }
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  };

  private readonly onDown = (event: PointerEvent): void => {
    this.down = { x: event.clientX, y: event.clientY };
  };

  private readonly onUp = (event: PointerEvent): void => {
    const start = this.down;
    this.down = null;
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_DISTANCE) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const point = new Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(point, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables, false)[0];
    const pick = hit?.object.userData.pick as { kind: "group" | "project"; id: string } | undefined;
    if (!pick) return;
    if (pick.kind === "group") this.events.onPickGroup(pick.id);
    else this.events.onPickProject(pick.id);
  };

  private clearThings(): void {
    for (const p of this.placed.values()) this.removePlaced(p);
    this.placed.clear();
  }

  private removePlaced(p: Placed): void {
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
      });
      child.removeFromParent();
    }
    this.pickables = this.pickables.filter((o) => o.userData.pick?.kind !== "group");
    const ground = new Color(themeColor("--scene-ground"));
    const rust = new Color(themeColor("--rust"));
    for (const d of model.layout.districts) this.addDistrict(d, ground, rust, model.dimGroups.has(d.id));
    this.traffic = [];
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
    const tag = label(`${d.name} · LEVEL ${d.level}`, dim ? "group dim" : "group", () => this.events.onPickGroup(d.id));
    tag.position.set(d.x, 0.2, d.z + d.depth / 2);
    this.districtsGroup.add(plate, edges, tag);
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
        if (placed) this.removePlaced(placed);
        placed = this.buildPlaced(project, thing, input, key);
        this.placed.set(project.id, placed);
      }
      placed.holder.position.set(slot.x, 0, slot.z);
    }
  }

  private buildPlaced(project: ProjectModel, thing: GrowThing, input: ThingInput, key: string): Placed {
    const object = thing.build(input);
    const height = (object.userData.height as number | undefined) ?? 4;
    const holder = new Group();
    holder.add(object);
    const proxy = new Mesh(unitBox, proxyMaterial);
    proxy.scale.set(thing.footprint, height, thing.footprint);
    proxy.position.y = height / 2;
    proxy.userData.pick = { kind: "project", id: project.id };
    const tag = label(`${project.name} L${project.base.level}`, project.rusty ? "project rusty" : "project", () => this.events.onPickProject(project.id));
    tag.position.set(0, height + 0.8, 0);
    holder.add(proxy, tag);
    this.thingsGroup.add(holder);
    this.pickables.push(proxy);
    return { holder, object, proxy, thing, input, key, height };
  }
}
