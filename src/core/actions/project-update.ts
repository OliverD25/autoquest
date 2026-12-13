import { z } from "zod";
import { defineAction } from "../action.js";
import type { Change } from "../result.js";
import { RuleError } from "../result.js";
import { loadGroups, requireGroup } from "../groups.js";
import { LINK_KEYS, loadTracked, saveTracked } from "../tracked.js";
import { linkInputs } from "./project-track.js";

export const projectUpdate = defineAction({
  name: "project.update",
  description: "Change the name or the links of a tracked project",
  input: z.object({
    id: z.string().min(1).describe("project id"),
    name: z.string().min(1).optional().describe("new project name"),
    group: z.string().min(1).optional().describe("new group id"),
    ...linkInputs,
  }),
  risk: "low",
  changesData: true,
  async handler(input) {
    const file = await loadTracked();
    const index = file.projects.findIndex((p) => p.id === input.id);
    const current = file.projects[index];
    if (!current) throw new RuleError("unknown_project", `No tracked project with id "${input.id}".`);

    const next = { ...current, links: { ...current.links } };
    const changes: Change[] = [];
    if (input.name !== undefined && input.name !== current.name) {
      changes.push({ entity: "project", id: current.id, field: "name", from: current.name, to: input.name });
      next.name = input.name;
    }
    if (input.group !== undefined) {
      requireGroup((await loadGroups()).file, input.group);
      if (input.group !== current.group) {
        changes.push({ entity: "project", id: current.id, field: "group", from: current.group, to: input.group });
        next.group = input.group;
      }
    }
    for (const key of LINK_KEYS) {
      const value = input[key];
      if (value !== undefined && value !== current.links[key]) {
        changes.push({
          entity: "project",
          id: current.id,
          field: `links.${key}`,
          from: current.links[key] ?? null,
          to: value,
        });
        next.links[key] = value;
      }
    }

    const given = input.name !== undefined || input.group !== undefined || LINK_KEYS.some((k) => input[k] !== undefined);
    if (!given) throw new RuleError("nothing_to_update", "Give a name, a group or at least one link.");

    const projects = file.projects.map((p, i) => (i === index ? next : p));
    return { changes, data: { project: next }, commit: () => saveTracked({ ...file, projects }) };
  },
});
