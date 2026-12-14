import { z } from "zod";
import { defineAction } from "../action.js";
import { loadGroups } from "../groups.js";
import { loadTracked } from "../tracked.js";
import { DEFAULT_GROWS, WORLD } from "../world.js";

export const worldList = defineAction({
  name: "world.list",
  description: "List the things that can grow on the screen, and what each group and project grows now",
  input: z.object({}),
  risk: "low",
  changesData: false,
  async handler() {
    const groups = (await loadGroups()).file.groups;
    const projects = (await loadTracked()).projects;
    const groupGrows = new Map(groups.map((g) => [g.id, g.grows ?? DEFAULT_GROWS]));
    return {
      changes: [],
      data: {
        default: DEFAULT_GROWS,
        world: WORLD,
        groups: groups.map((g) => ({ id: g.id, grows: groupGrows.get(g.id) })),
        projects: projects.map((p) => ({
          id: p.id,
          grows: p.grows ?? groupGrows.get(p.group) ?? DEFAULT_GROWS,
          growsFrom: p.grows ? "project" : "group",
        })),
      },
    };
  },
});
