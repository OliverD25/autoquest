export type { GameState } from "../../src/core/state-schema.js";
import type { GameState } from "../../src/core/state-schema.js";

export type Project = GameState["projects"][number];
export type Group = GameState["groups"][number];
export type Boss = GameState["bosses"][number];
export type StateTask = GameState["tasks"]["now"][number];
export type { GrowsId } from "../../src/core/world.js";
