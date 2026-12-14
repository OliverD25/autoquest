import { isAbsolute, resolve } from "node:path";
import { z } from "zod";
import { defineAction } from "../action.js";
import { RuleError } from "../result.js";
import { growsId } from "../world.js";
import { DEFAULT_GROUP_ID, loadGroups, requireGroup, saveGroups } from "../groups.js";
import {
  isDirectory,
  LINK_KEYS,
  loadTracked,
  realOrSelf,
  saveTracked,
  slugify,
  type TrackedProject,
} from "../tracked.js";

export const linkInputs = {
  roadmapBoard: z.string().optional().describe("link to the roadmap board"),
  notionDesk: z.string().optional().describe("link to the Notion desk"),
  chat: z.string().optional().describe("link to the project chat"),
  repo: z.string().optional().describe("link to the repository"),
};

export const projectTrack = defineAction({
  name: "project.track",
  description: "Add a project to the tracked list",
  input: z.object({
    name: z.string().min(1).describe("project name"),
    path: z.string().min(1).optional().describe("absolute path of the project folder (leave out for a plain project)"),
    group: z.string().min(1).optional().describe(`group id (default "${DEFAULT_GROUP_ID}")`),
    grows: growsId.optional().describe("what this project grows on the screen (see world list); default follows its group"),
    ...linkInputs,
  }),
  risk: "low",
  changesData: true,
  async handler(input, ctx) {
    const id = slugify(input.name);
    if (!id) throw new RuleError("invalid_name", "The name must contain a letter or a digit.");
    const groups = await loadGroups();
    const group = requireGroup(groups.file, input.group ?? DEFAULT_GROUP_ID).id;

    let path: string | undefined;
    if (input.path !== undefined) {
      if (!isAbsolute(input.path)) throw new RuleError("path_not_absolute", "The path must be absolute.");
      path = resolve(input.path);
      if (!isDirectory(path)) throw new RuleError("path_not_a_directory", "The path does not exist or is not a folder.");
    }

    const file = await loadTracked();
    if (file.projects.some((p) => p.id === id)) {
      throw new RuleError("duplicate_id", `A project with id "${id}" is already tracked.`);
    }
    if (path !== undefined) {
      const real = realOrSelf(path);
      if (file.projects.some((p) => p.path !== undefined && realOrSelf(p.path) === real)) {
        throw new RuleError("duplicate_path", "This folder is already tracked.");
      }
    }

    const links: TrackedProject["links"] = {};
    for (const key of LINK_KEYS) {
      const value = input[key];
      if (value !== undefined) links[key] = value;
    }
    const project: TrackedProject = {
      id,
      name: input.name,
      kind: path === undefined ? "plain" : "code",
      ...(path === undefined ? {} : { path }),
      group,
      ...(input.grows === undefined ? {} : { grows: input.grows }),
      links,
      addedAt: ctx.now.toISOString(),
    };
    return {
      changes: [{ entity: "project", id, field: "tracked", from: false, to: true }],
      data: { project },
      commit: async () => {
        if (!groups.existed) await saveGroups(groups.file);
        await saveTracked({ ...file, projects: [...file.projects, project] });
      },
    };
  },
});
