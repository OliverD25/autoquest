import type { GrowsId } from "../../types.js";
import type { GrowThing } from "./contract.js";
import { tower } from "./tower.js";

/** One file per thing plus one line here. A library id with no entry draws a tower. */
const REGISTRY: Partial<Record<GrowsId, GrowThing>> = {
  tower,
};

export function thingFor(grows: string): GrowThing {
  return REGISTRY[grows as GrowsId] ?? tower;
}
