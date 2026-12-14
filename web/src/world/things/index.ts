import type { GrowsId } from "../../types.js";
import type { GrowThing } from "./contract.js";
import { castle } from "./castle.js";
import { rocket } from "./rocket.js";
import { ship } from "./ship.js";
import { tower } from "./tower.js";
import { tree } from "./tree.js";

/** One file per thing plus one line here. A library id with no entry draws a tower. */
const REGISTRY: Partial<Record<GrowsId, GrowThing>> = {
  tower,
  tree,
  rocket,
  castle,
  ship,
};

export function thingFor(grows: string): GrowThing {
  return REGISTRY[grows as GrowsId] ?? tower;
}
