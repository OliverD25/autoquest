import type { GrowsId } from "../../types.js";
import type { GrowThing } from "./contract.js";
import { rocket } from "./rocket.js";
import { tower } from "./tower.js";
import { tree } from "./tree.js";

/** One file per thing plus one line here. A library id with no entry draws a tower. */
const REGISTRY: Partial<Record<GrowsId, GrowThing>> = {
  tower,
  tree,
  rocket,
};

export function thingFor(grows: string): GrowThing {
  return REGISTRY[grows as GrowsId] ?? tower;
}
