import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import { FOOTPRINT } from "../layout.js";
import type { GrowThing, ThingInput } from "./contract.js";
import { basicMaterial, dashedMaterial, lineMaterial, sceneColor, shareGeometry, solidMaterial } from "./materials.js";
import { makeRandom } from "./seed.js";
import { dashedBox } from "./shapes.js";
import { beaconOn, FLOOR_HEIGHT, floorCount, isRusty, litShare, litWindowCount, towerHeight } from "./tower-math.js";

const WIDTH = 2.2;
const FACES = 4;
const WINDOWS_PER_FACE = 3;
const BLINK_EVERY = 6;

const unitBox = shareGeometry(new BoxGeometry(1, 1, 1));
const windowPlane = shareGeometry(new PlaneGeometry(1, 1));
const beaconBall = shareGeometry(new SphereGeometry(0.18, 10, 8));
const windowMaterial = new MeshBasicMaterial();

type Blinker = { index: number; phase: number; rate: number; on: boolean };

type TowerState = {
  windows: InstancedMesh;
  lit: Color;
  off: Color;
  blinkers: Blinker[];
  beacon: Mesh | null;
  crane: Object3D | null;
  outline: LineSegments | null;
  bossColour: string;
};

function ring(positions: number[], y: number, half: number): void {
  const corners: Array<[number, number]> = [[-half, -half], [half, -half], [half, half], [-half, half]];
  corners.forEach(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4] ?? [x, z];
    positions.push(x, y, z, nx, y, nz);
  });
}

function edgeGeometry(boundaries: number[], half: number): BufferGeometry {
  const positions: number[] = [];
  for (const y of boundaries) ring(positions, y, half);
  const top = boundaries[boundaries.length - 1] ?? 0;
  for (const [x, z] of [[-half, -half], [half, -half], [half, half], [-half, half]] as const) positions.push(x, 0, z, x, top, z);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

function buildWindows(floors: number, boundaries: number[], input: ThingInput, lit: Color, off: Color, rusty: boolean) {
  const count = floors * FACES * WINDOWS_PER_FACE;
  const mesh = new InstancedMesh(windowPlane, windowMaterial, count);
  const dummy = new Object3D();
  const random = makeRandom(input.seed);
  const ranks: Array<{ index: number; rank: number }> = [];
  let index = 0;
  for (let floor = 0; floor < floors; floor++) {
    const low = boundaries[floor] ?? 0;
    const high = boundaries[floor + 1] ?? low;
    for (let face = 0; face < FACES; face++) {
      const angle = (face * Math.PI) / 2;
      for (let slot = 0; slot < WINDOWS_PER_FACE; slot++) {
        const along = (slot - 1) * 0.65;
        dummy.position.set(Math.sin(angle) * (WIDTH / 2 + 0.01) + Math.cos(angle) * along, (low + high) / 2, Math.cos(angle) * (WIDTH / 2 + 0.01) - Math.sin(angle) * along);
        dummy.rotation.set(0, angle, 0);
        dummy.scale.set(0.38, Math.max(0.06, (high - low) * 0.5), 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        mesh.setColorAt(index, off);
        ranks.push({ index, rank: random() });
        index += 1;
      }
    }
  }
  const litCount = rusty ? 0 : litWindowCount(count, litShare(input.pointsMet, input.pointsTotal, rusty));
  const chosen = ranks.sort((a, b) => a.rank - b.rank).slice(0, litCount);
  const blinkers: Blinker[] = [];
  chosen.forEach(({ index: i }, k) => {
    mesh.setColorAt(i, lit);
    if (k % BLINK_EVERY === 0) blinkers.push({ index: i, phase: random() * 6.28, rate: 1 + random() * 2, on: true });
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return { mesh, blinkers };
}

function nextFloorOutline(floors: number, top: number, colour: string): LineSegments {
  const half = WIDTH / 2 + 0.04;
  const upper = towerHeight(floors + 1);
  const positions: number[] = [];
  ring(positions, top, half);
  ring(positions, upper, half);
  for (const [x, z] of [[-half, -half], [half, -half], [half, half], [-half, half]] as const) positions.push(x, top, z, x, upper, z);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  const outline = new LineSegments(geometry, dashedMaterial(colour));
  outline.computeLineDistances();
  return outline;
}

function buildCrane(top: number, colour: string): Group {
  const crane = new Group();
  const mast = new Mesh(unitBox, basicMaterial(colour));
  mast.scale.set(0.1, 1.1, 0.1);
  mast.position.y = top + 0.55;
  const arm = new Group();
  arm.position.y = top + 1.1;
  const beam = new Mesh(unitBox, basicMaterial(colour));
  beam.scale.set(1.8, 0.08, 0.08);
  beam.position.x = 0.5;
  const weight = new Mesh(unitBox, basicMaterial(colour));
  weight.scale.set(0.22, 0.22, 0.22);
  weight.position.x = -0.6;
  arm.add(beam, weight);
  crane.add(mast, arm);
  crane.userData.arm = arm;
  return crane;
}

const SLAB_HEIGHT = 0.15;

/** Level 0: a foundation slab with the outline of the first floor. */
function buildFoundation(input: ThingInput): Object3D {
  const rusty = isRusty(input.rusty, input.idleDays);
  const edge = rusty ? sceneColor("--rust-line") : input.colour;
  const slab = new Mesh(unitBox, solidMaterial(sceneColor(rusty ? "--rust-fill" : "--scene-body")));
  slab.scale.set(WIDTH, SLAB_HEIGHT, WIDTH);
  slab.position.y = SLAB_HEIGHT / 2;
  const root = new Group();
  root.add(slab, new LineSegments(edgeGeometry([0, SLAB_HEIGHT], WIDTH / 2), lineMaterial(edge)), dashedBox(WIDTH + 0.04, SLAB_HEIGHT, SLAB_HEIGHT + FLOOR_HEIGHT, [0, 0], edge));
  root.userData.height = SLAB_HEIGHT + FLOOR_HEIGHT + 0.2;
  root.userData.width = WIDTH;
  return root;
}

function build(input: ThingInput): Object3D {
  if (input.level < 1) return buildFoundation(input);
  const floors = floorCount(input.level);
  const boundaries = Array.from({ length: floors + 1 }, (_, i) => towerHeight(i));
  const top = boundaries[floors] ?? 0;
  const rusty = isRusty(input.rusty, input.idleDays);
  const edgeColour = rusty ? sceneColor("--rust-line") : input.colour;
  const lit = new Color(input.colour);
  const off = new Color(sceneColor("--line"));

  const root = new Group();
  const body = new Mesh(unitBox, solidMaterial(sceneColor(rusty ? "--rust-fill" : "--scene-body")));
  body.scale.set(WIDTH, top, WIDTH);
  body.position.y = top / 2;
  root.add(body, new LineSegments(edgeGeometry(boundaries, WIDTH / 2), lineMaterial(edgeColour)));

  const { mesh, blinkers } = buildWindows(floors, boundaries, input, lit, off, rusty);
  root.add(mesh);

  let beacon: Mesh | null = null;
  if (beaconOn(input.momentum, rusty)) {
    beacon = new Mesh(beaconBall, basicMaterial(input.colour));
    beacon.position.y = top + 0.3;
    root.add(beacon);
  }

  let crane: Group | null = null;
  let outline: LineSegments | null = null;
  const bossColour = sceneColor("--pink");
  if (input.boss) {
    crane = buildCrane(top, bossColour);
    outline = nextFloorOutline(floors, top, bossColour);
    root.add(crane, outline);
  }

  const state: TowerState = { windows: mesh, lit, off, blinkers, beacon, crane, outline, bossColour };
  root.userData.tower = state;
  root.userData.height = top + (crane ? 1.3 : 0.6);
  root.userData.bodyTop = top;
  root.userData.width = WIDTH;
  return root;
}

function update(object: Object3D, _input: ThingInput, t: number): void {
  const state = object.userData.tower as TowerState | undefined;
  if (!state) return;
  let changed = false;
  for (const b of state.blinkers) {
    const on = Math.sin(t * b.rate + b.phase) > -0.3;
    if (on !== b.on) {
      b.on = on;
      state.windows.setColorAt(b.index, on ? state.lit : state.off);
      changed = true;
    }
  }
  if (changed && state.windows.instanceColor) state.windows.instanceColor.needsUpdate = true;
  if (state.beacon) state.beacon.scale.setScalar(1 + 0.45 * Math.sin(t * 4));
  const arm = state.crane?.userData.arm as Object3D | undefined;
  if (arm) arm.rotation.y = t * 0.5;
  if (state.outline) dashedMaterial(state.bossColour).opacity = 0.55 + 0.35 * Math.sin(t * 3);
}

export const tower: GrowThing = { id: "tower", footprint: FOOTPRINT, widthShare: 0.75, build, update };
