import { Color, Group, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { FOOTPRINT } from "../layout.js";
import type { GrowThing, ThingInput } from "./contract.js";
import { basicMaterial, sceneColor, tint } from "./materials.js";
import { launchTowerHeight, litLights, puffPhase, PUFFS, rocketHeight, stageCount, STAGE_HEIGHT } from "./rocket-math.js";
import { ballMesh, part } from "./shapes.js";
import { isRusty } from "./tower-math.js";

const ROCKET_X = -0.45;
const TOWER_X = 0.75;
const PAD_HEIGHT = 0.2;
const TOWER_SIZE = 0.3;
const ROCKET_RADIUS = 0.33;
const LIGHT_SPACING = 0.42;

type RocketState = { beacon: Mesh | null; puffs: Mesh[] };

const steam = new Map<number, MeshBasicMaterial>();

function steamMaterial(index: number): MeshBasicMaterial {
  let m = steam.get(index);
  if (!m) steam.set(index, (m = new MeshBasicMaterial({ color: new Color(sceneColor("--text")), transparent: true, opacity: 0.4, depthWrite: false })));
  return m;
}

function build(input: ThingInput): Object3D {
  const rusty = isRusty(input.rusty, input.idleDays);
  const body = sceneColor("--scene-body");
  const edge = rusty ? sceneColor("--rust-line") : input.colour;
  const fill = rusty ? sceneColor("--rust-fill") : tint(body, edge, 0.18);
  const noseEdge = rusty ? sceneColor("--rust-line") : sceneColor("--pink");
  const stages = stageCount(input.level);
  const towerH = launchTowerHeight(input.level);
  const root = new Group();

  root.add(part("box", [2.6, PAD_HEIGHT, 2.4], [0, 0, 0], fill, edge));
  for (let i = 0; i < stages; i++) root.add(part("cylinder", [0.66, STAGE_HEIGHT, 0.66], [ROCKET_X, PAD_HEIGHT + i * STAGE_HEIGHT, 0], fill, edge));
  const noseBase = PAD_HEIGHT + stages * STAGE_HEIGHT;
  if (stages > 0) root.add(part("cone", [0.66, 0.8, 0.66], [ROCKET_X, noseBase, 0], rusty ? sceneColor("--rust-fill") : tint(body, noseEdge, 0.4), noseEdge));

  root.add(part("box", [TOWER_SIZE, towerH, TOWER_SIZE], [TOWER_X, PAD_HEIGHT, 0], fill, edge));
  const armY = PAD_HEIGHT + Math.min(towerH, noseBase) * 0.6;
  const armFrom = ROCKET_X + ROCKET_RADIUS;
  const armTo = TOWER_X - TOWER_SIZE / 2;
  root.add(part("box", [armTo - armFrom, 0.07, 0.07], [(armFrom + armTo) / 2, armY, 0], fill, edge));

  const slots = Math.max(3, Math.floor(towerH / LIGHT_SPACING));
  const lit = litLights(slots * 2, input.pointsMet, input.pointsTotal, rusty);
  const on = sceneColor("--amber");
  const off = sceneColor("--line");
  for (let i = 0; i < slots * 2; i++) {
    const level = i % slots;
    const y = PAD_HEIGHT + 0.2 + level * ((towerH - 0.4) / slots);
    const face = i < slots;
    const colour = i < lit ? on : off;
    root.add(part("box", face ? [0.1, 0.1, 0.03] : [0.03, 0.1, 0.1], face ? [TOWER_X, y, TOWER_SIZE / 2] : [TOWER_X + TOWER_SIZE / 2, y, 0], colour, null));
  }

  let beacon: Mesh | null = null;
  if (!rusty) {
    beacon = ballMesh(0.22, [TOWER_X, PAD_HEIGHT + towerH + 0.18, 0], basicMaterial(sceneColor("--amber")));
    root.add(beacon);
  }

  const puffs: Mesh[] = [];
  if (input.boss && !rusty) {
    for (let i = 0; i < PUFFS; i++) {
      const puff = ballMesh(1, [ROCKET_X + (i - 1.5) * 0.18, PAD_HEIGHT, 0.5 * (i % 2 ? 1 : -1)], steamMaterial(i));
      root.add(puff);
      puffs.push(puff);
    }
  }

  root.userData.rocket = { beacon, puffs } satisfies RocketState;
  root.userData.width = 2.6;
  root.userData.bodyTop = PAD_HEIGHT + rocketHeight(input.level);
  root.userData.height = Math.max(PAD_HEIGHT + rocketHeight(input.level), PAD_HEIGHT + towerH + 0.5);
  return root;
}

function update(object: Object3D, _input: ThingInput, t: number): void {
  const state = object.userData.rocket as RocketState | undefined;
  if (!state) return;
  if (state.beacon) state.beacon.scale.setScalar(0.22 * (1 + 0.45 * Math.sin(t * 4)));
  state.puffs.forEach((puff, i) => {
    const phase = puffPhase(t, i);
    puff.scale.setScalar(0.15 + 0.55 * phase);
    puff.position.y = PAD_HEIGHT + 0.1 + phase * 0.9;
    steamMaterial(i).opacity = 0.45 * (1 - phase);
  });
}

export const rocket: GrowThing = { id: "rocket", footprint: FOOTPRINT, build, update };
