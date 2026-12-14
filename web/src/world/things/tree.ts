import { BufferAttribute, BufferGeometry, Group, LineSegments, type Object3D } from "three";
import { FOOTPRINT } from "../layout.js";
import type { GrowThing, ThingInput } from "./contract.js";
import { basicMaterial, lineMaterial, sceneColor, tint } from "./materials.js";
import { makeRandom } from "./seed.js";
import { ballMesh, part } from "./shapes.js";
import { isRusty } from "./tower-math.js";
import { crownRadius, fruitCount, ringCount, ringRadius, RING_HEIGHT, RING_STEP, SPROUT_HEIGHT, swayOn, treeHeight, trunkHeight } from "./tree-math.js";

const BRANCHES_PER_RING = 5;
const FRUIT_SIZE = 0.2;

type TreeState = { crown: Group; sway: boolean; bud: Object3D | null; fruit: Object3D[] };

function bareBranches(rings: number, widest: number, colour: string): LineSegments {
  const positions: number[] = [];
  for (let ring = 0; ring < rings; ring++) {
    const y = ring * RING_STEP + 0.2;
    const reach = ringRadius(widest, ring) * 0.8;
    for (let b = 0; b < BRANCHES_PER_RING; b++) {
      const angle = (b / BRANCHES_PER_RING) * Math.PI * 2 + ring * 0.7;
      const x = Math.cos(angle) * reach;
      const z = Math.sin(angle) * reach;
      positions.push(0, y, 0, x, y + 0.45, z, x, y + 0.45, z, x * 1.1, y + 0.8, z * 1.1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  return new LineSegments(geometry, lineMaterial(colour));
}

/** Level 0: a sprout with two small leaves. */
function buildSprout(input: ThingInput): Object3D {
  const rusty = isRusty(input.rusty, input.idleDays);
  const body = sceneColor("--scene-body");
  const leaf = rusty ? sceneColor("--rust-line") : sceneColor("--leaf");
  const trunk = rusty ? sceneColor("--rust-line") : sceneColor("--amber");
  const root = new Group();
  root.add(
    part("cylinder", [0.14, 0.45, 0.14], [0, 0, 0], tint(body, trunk, 0.4), trunk),
    part("cone", [0.75, 0.5, 0.75], [0, 0.3, 0], rusty ? sceneColor("--rust-fill") : tint(body, leaf, 0.3), leaf),
    part("cone", [0.5, 0.4, 0.5], [0, 0.65, 0], rusty ? sceneColor("--rust-fill") : tint(body, leaf, 0.3), leaf),
  );
  root.userData.height = SPROUT_HEIGHT;
  root.userData.width = 1;
  return root;
}

function build(input: ThingInput): Object3D {
  if (input.level < 1) return buildSprout(input);
  const rusty = isRusty(input.rusty, input.idleDays);
  const body = sceneColor("--scene-body");
  const edge = rusty ? sceneColor("--rust-line") : sceneColor("--leaf");
  const trunkColour = rusty ? sceneColor("--rust-line") : sceneColor("--amber");
  const trunkH = trunkHeight(input.level);
  const rings = ringCount(input.level);
  const widest = crownRadius(input.level);
  const base = trunkH * 0.7;

  const root = new Group();
  root.add(part("cylinder", [0.3, trunkH, 0.3], [0, 0, 0], tint(body, trunkColour, rusty ? 0.5 : 0.35), trunkColour));

  const crown = new Group();
  crown.position.y = base;
  const state: TreeState = { crown, sway: swayOn(input.momentum, rusty), bud: null, fruit: [] };
  if (rusty) {
    crown.add(bareBranches(rings, widest, edge));
  } else {
    const leaf = tint(body, edge, 0.25);
    for (let ring = 0; ring < rings; ring++) {
      const r = ringRadius(widest, ring) * 2;
      crown.add(part("cone", [r, RING_HEIGHT, r], [0, ring * RING_STEP, 0], leaf, edge));
    }
    const random = makeRandom(input.seed);
    const fruitMaterial = basicMaterial(sceneColor("--pink"));
    for (let i = 0; i < fruitCount(input.pointsMet, rusty); i++) {
      const ring = i % rings;
      const angle = i * 2.4 + random();
      const reach = ringRadius(widest, ring) * 0.8;
      const fruit = ballMesh(FRUIT_SIZE, [Math.cos(angle) * reach, ring * RING_STEP + 0.22, Math.sin(angle) * reach], fruitMaterial);
      crown.add(fruit);
      state.fruit.push(fruit);
    }
    if (input.boss) {
      const bud = part("pyramid", [0.3, 0.5, 0.3], [0, (rings - 1) * RING_STEP + RING_HEIGHT - 0.05, 0], tint(body, sceneColor("--amber"), 0.6), sceneColor("--amber"));
      crown.add(bud);
      state.bud = bud;
    }
  }
  root.add(crown);
  root.userData.tree = state;
  root.userData.height = treeHeight(input.level) + (state.bud ? 0.5 : 0.2);
  root.userData.width = widest * 2;
  root.userData.bodyTop = treeHeight(input.level);
  return root;
}

function update(object: Object3D, _input: ThingInput, t: number): void {
  const state = object.userData.tree as TreeState | undefined;
  if (!state) return;
  if (state.sway) {
    state.crown.rotation.z = Math.sin(t * 0.7) * 0.035;
    state.crown.rotation.x = Math.cos(t * 0.5) * 0.025;
  }
  if (state.bud) state.bud.scale.set(0.3, 0.5, 0.3).multiplyScalar(1 + 0.3 * Math.sin(t * 4));
  state.fruit.forEach((f, i) => f.scale.setScalar(FRUIT_SIZE * (1 + 0.12 * Math.sin(t * 2 + i))));
}

export const tree: GrowThing = { id: "tree", footprint: FOOTPRINT, build, update };
