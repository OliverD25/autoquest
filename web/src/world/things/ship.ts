import { Group, type Object3D } from "three";
import { FOOTPRINT } from "../layout.js";
import type { GrowThing, ThingInput } from "./contract.js";
import { basicMaterial, sceneColor, tint } from "./materials.js";
import { colouredCount, colouredSet, containerCount, containerSlot, DECK_HEIGHT, deckCount, shipHeight } from "./ship-math.js";
import { ballMesh, part } from "./shapes.js";
import { beaconOn, isRusty } from "./tower-math.js";

const HULL_Y = 0.12;
const HULL_HEIGHT = 0.4;
const KEEL_HEIGHT = 0.2;
const HULL_FROM = -1.3;
const HULL_LENGTH = 1.9;
const BEAM = 0.8;
const BOW_LENGTH = 0.7;
const CRATE = { x: 0.34, y: 0.22, z: 0.32 };
const CRATES_FROM = -0.45;
const CRANE_X = 0.3;
const QUAY_Z = 1.15;
const CRANE_HEIGHT = 2.1;
const ARM_LENGTH = 1.2;

type ShipState = { vessel: Group; bob: boolean; arm: Object3D | null };

function build(input: ThingInput): Object3D {
  const rusty = isRusty(input.rusty, input.idleDays);
  const body = sceneColor("--scene-body");
  const edge = rusty ? sceneColor("--rust-line") : input.colour;
  const hullFill = rusty ? sceneColor("--rust-fill") : tint(body, edge, 0.18);
  const water = rusty ? sceneColor("--rust-line") : sceneColor("--blue");
  const root = new Group();
  const hullHeight = input.level < 1 ? KEEL_HEIGHT : HULL_HEIGHT;
  const deckTop = HULL_Y + hullHeight;

  root.add(part("box", [2.9, 0.1, 2.2], [0, 0, -0.2], tint(body, water, rusty ? 0.1 : 0.28), water));
  root.add(part("box", [2.9, 0.3, 0.5], [0, 0, QUAY_Z], tint(body, sceneColor("--muted"), 0.2), rusty ? sceneColor("--rust-line") : sceneColor("--muted")));

  const vessel = new Group();
  vessel.add(part("box", [HULL_LENGTH, hullHeight, BEAM], [HULL_FROM + HULL_LENGTH / 2, HULL_Y, 0], hullFill, edge));
  vessel.add(part("wedge", [BOW_LENGTH, hullHeight, BEAM], [HULL_FROM + HULL_LENGTH, HULL_Y, 0], hullFill, edge));

  const decks = deckCount(input.level);
  for (let i = 0; i < decks; i++) {
    const shrink = i * 0.04;
    vessel.add(part("box", [0.5 - shrink, DECK_HEIGHT, 0.6 - shrink], [HULL_FROM + 0.4, deckTop + i * DECK_HEIGHT, 0], hullFill, edge));
  }
  if (!rusty) vessel.add(ballMesh(0.14, [HULL_FROM + 0.4, deckTop + decks * DECK_HEIGHT + 0.1, 0], basicMaterial(sceneColor("--accent"))));

  const crates = containerCount(input.level);
  const coloured = colouredSet(crates, colouredCount(crates, input.pointsMet, input.pointsTotal, rusty), input.seed);
  const palette = [sceneColor("--accent"), sceneColor("--amber"), sceneColor("--pink")];
  const plain = sceneColor("--line");
  for (let i = 0; i < crates; i++) {
    const { layer, column, row } = containerSlot(i);
    const colour = rusty ? sceneColor("--rust-line") : coloured.has(i) ? (palette[i % palette.length] ?? plain) : sceneColor("--muted");
    const fill = coloured.has(i) && !rusty ? tint(body, colour, 0.55) : tint(body, colour, 0.2);
    vessel.add(part("box", [CRATE.x, CRATE.y, CRATE.z], [CRATES_FROM + CRATE.x / 2 + column * (CRATE.x + 0.03), deckTop + layer * CRATE.y, (row - 0.5) * (CRATE.z + 0.04)], fill, colour));
  }
  root.add(vessel);

  let arm: Object3D | null = null;
  if (input.boss && !rusty) {
    const crane = sceneColor("--amber");
    root.add(part("box", [0.14, CRANE_HEIGHT, 0.14], [CRANE_X, 0.3, QUAY_Z], tint(body, crane, 0.4), crane));
    arm = new Group();
    arm.position.set(CRANE_X, 0.3 + CRANE_HEIGHT, QUAY_Z);
    arm.add(part("box", [0.1, 0.1, ARM_LENGTH], [0, -0.05, -ARM_LENGTH / 2 + 0.15], tint(body, crane, 0.4), crane));
    arm.add(part("box", [0.03, 0.45, 0.03], [0, -0.5, -ARM_LENGTH + 0.2], crane, null));
    arm.add(part("box", [0.14, 0.08, 0.14], [0, -0.58, -ARM_LENGTH + 0.2], crane, null));
    root.add(arm);
  }

  const state: ShipState = { vessel, bob: beaconOn(input.momentum, rusty), arm };
  root.userData.ship = state;
  root.userData.width = 2.9;
  root.userData.bodyTop = deckTop;
  root.userData.height = Math.max(shipHeight(input.level, crates), arm ? CRANE_HEIGHT + 0.5 : 0);
  return root;
}

function update(object: Object3D, _input: ThingInput, t: number): void {
  const state = object.userData.ship as ShipState | undefined;
  if (!state) return;
  if (state.bob) {
    state.vessel.position.y = Math.sin(t * 1.4) * 0.025;
    state.vessel.rotation.z = Math.sin(t * 1.1) * 0.012;
  }
  if (state.arm) state.arm.rotation.y = Math.sin(t * 0.35) * 0.55;
}

export const ship: GrowThing = { id: "ship", footprint: FOOTPRINT, heightShare: 0.45, build, update };
