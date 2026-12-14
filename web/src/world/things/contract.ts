import type { Object3D } from "three";

export type BossInput = { pointsMet: number; pointsTotal: number; tasksDone: number; tasksTotal: number };

export type ThingInput = {
  level: number;
  /** Stage points met and total, summed over the project's current stages. */
  pointsMet: number;
  pointsTotal: number;
  /** 0 to 100. */
  momentum: number;
  idleDays: number;
  rusty: boolean;
  boss: BossInput | null;
  colour: string;
  /** Stable number from the project id: the same project always looks the same. */
  seed: number;
};

export type GrowThing = {
  id: string;
  /** Side of the square the thing needs on the ground, in scene units. */
  footprint: number;
  /** Share of the common height a kind aims for: low kinds such as a ship take less than a tower. Default 1. */
  heightShare?: number;
  /** Share of the footprint a kind is as wide as. A tower is narrower than a ship so it reads as tall. Default 1. */
  widthShare?: number;
  build: (input: ThingInput) => Object3D;
  /** Optional nicer build animation after a level up. `progress` runs 0 to 1, already eased. Without it the scene scales the object. */
  animateGrow?: (object: Object3D, progress: number) => void;
  update?: (object: Object3D, input: ThingInput, timeSeconds: number) => void;
};
