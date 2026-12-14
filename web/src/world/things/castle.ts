import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Object3D } from "three";
import { castleHeight, flagCount, hasKeep, keepHeight, ROOF_HEIGHT, tentHeight, TOWER_FLOOR, towerCount, towerHeight, wallHeight } from "./castle-math.js";
import { FOOTPRINT } from "../layout.js";
import type { GrowThing, ThingInput } from "./contract.js";
import { dashedMaterial, sceneColor, shareGeometry, tint } from "./materials.js";
import { dashedBox, part } from "./shapes.js";
import { isRusty } from "./tower-math.js";

const HALF = 1.3;
const WALL = 0.16;
const TOWER_SIZE = 0.52;
const POLE_HEIGHT = 0.5;
const CORNERS: Array<[number, number]> = [[1, 1], [-1, 1], [1, -1], [-1, -1]];

const flagPlane = shareGeometry(new PlaneGeometry(0.3, 0.18).translate(0.15, 0, 0));
const flagMaterials = new Map<string, MeshBasicMaterial>();

type CastleState = { flags: Object3D[]; outline: boolean; outlineColour: string };

function flagMaterial(colour: string): MeshBasicMaterial {
  let m = flagMaterials.get(colour);
  if (!m) flagMaterials.set(colour, (m = new MeshBasicMaterial({ color: new Color(colour), side: DoubleSide })));
  return m;
}

function build(input: ThingInput): Object3D {
  const rusty = isRusty(input.rusty, input.idleDays);
  const body = sceneColor("--scene-body");
  const edge = rusty ? sceneColor("--rust-line") : input.colour;
  const fill = rusty ? sceneColor("--rust-fill") : tint(body, edge, 0.18);
  const roofEdge = rusty ? sceneColor("--rust-line") : sceneColor("--pink");
  const roofFill = rusty ? sceneColor("--rust-fill") : tint(body, roofEdge, 0.4);
  const level = input.level;
  const wallH = wallHeight(level);
  const root = new Group();

  for (const [x, z, sx, sz] of [[0, HALF, HALF * 2, WALL], [0, -HALF, HALF * 2, WALL], [HALF, 0, WALL, HALF * 2], [-HALF, 0, WALL, HALF * 2]] as const) {
    root.add(part("box", [sx, wallH, sz], [x, 0, z], fill, edge));
  }

  if (hasKeep(level)) {
    const keepH = keepHeight(level);
    root.add(part("box", [1, keepH, 1], [0, 0, 0], fill, edge), part("pyramid", [1.2, 0.6, 1.2], [0, keepH, 0], roofFill, roofEdge));
  } else {
    root.add(part("pyramid", [1, tentHeight(level), 1], [0, 0, 0], roofFill, roofEdge));
  }

  const towers = towerCount(level);
  const towerH = towerHeight(level);
  const flags = flagCount(towers, input.pointsMet, input.pointsTotal, rusty);
  const flagColour = flagMaterial(input.colour);
  const state: CastleState = { flags: [], outline: false, outlineColour: sceneColor("--amber") };
  CORNERS.slice(0, towers).forEach(([sx, sz], i) => {
    const x = sx * HALF;
    const z = sz * HALF;
    root.add(part("box", [TOWER_SIZE, towerH, TOWER_SIZE], [x, 0, z], fill, edge), part("pyramid", [TOWER_SIZE + 0.14, ROOF_HEIGHT, TOWER_SIZE + 0.14], [x, towerH, z], roofFill, roofEdge));
    if (i < flags) {
      const top = towerH + ROOF_HEIGHT;
      root.add(part("box", [0.03, POLE_HEIGHT, 0.03], [x, top, z], sceneColor("--text"), null));
      const flag = new Mesh(flagPlane, flagColour);
      flag.position.set(x + 0.015, top + POLE_HEIGHT - 0.12, z);
      root.add(flag);
      state.flags.push(flag);
    }
  });

  if (input.boss && !rusty && towers > 0) {
    const [sx, sz] = CORNERS[0] ?? [1, 1];
    root.add(dashedBox(TOWER_SIZE + 0.06, towerH, towerH + TOWER_FLOOR, [sx * HALF, sz * HALF], state.outlineColour));
    state.outline = true;
  }

  root.userData.castle = state;
  root.userData.width = HALF * 2 + TOWER_SIZE;
  root.userData.bodyTop = castleHeight(level);
  root.userData.height = castleHeight(level) + (state.flags.length > 0 ? POLE_HEIGHT : 0);
  return root;
}

function update(object: Object3D, _input: ThingInput, t: number): void {
  const state = object.userData.castle as CastleState | undefined;
  if (!state) return;
  state.flags.forEach((flag, i) => {
    flag.rotation.y = Math.sin(t * 3 + i) * 0.4;
  });
  if (state.outline) dashedMaterial(state.outlineColour).opacity = 0.55 + 0.35 * Math.sin(t * 3);
}

export const castle: GrowThing = { id: "castle", footprint: FOOTPRINT, heightShare: 0.6, build, update };
