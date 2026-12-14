import { z } from "zod";

export const WORLD = [
  {
    id: "tower",
    name: "Neon tower",
    description: "A tower that rises floor by floor, and its neon signs light up as the project levels up.",
    fits: "software projects",
  },
  {
    id: "tree",
    name: "Tree",
    description: "A tree that grows taller, adds branches and leaves, and blooms when the project is active.",
    fits: "habits, health and long-running life areas",
  },
  {
    id: "rocket",
    name: "Rocket on a launch pad",
    description: "A rocket that is built stage by stage on its pad and lifts off higher with each finished stage.",
    fits: "projects with a clear launch or release",
  },
  {
    id: "castle",
    name: "Castle",
    description: "A castle that gets new walls, towers and flags as the project grows.",
    fits: "large projects with many parts",
  },
  {
    id: "ship",
    name: "Ship in a dock",
    description: "A ship that is built plank by plank in its dock, then raises sails when work is moving.",
    fits: "projects that carry something to a destination",
  },
] as const;

export type WorldThing = (typeof WORLD)[number];

export const WORLD_IDS = WORLD.map((w) => w.id) as [WorldThing["id"], ...Array<WorldThing["id"]>];
export const growsId = z.enum(WORLD_IDS);
export type GrowsId = z.infer<typeof growsId>;

export const DEFAULT_GROWS: GrowsId = "tower";
