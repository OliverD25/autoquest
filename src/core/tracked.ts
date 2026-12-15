import { realpathSync, statSync } from "node:fs";
import { z } from "zod";
import { readJson, writeJsonAtomic } from "./data-home.js";
import { growsId } from "./world.js";

const FILE = "tracked.json";

export const LINK_KEYS = ["roadmapBoard", "notionDesk", "chat", "repo"] as const;

const linksSchema = z.object({
  roadmapBoard: z.string().optional(),
  notionDesk: z.string().optional(),
  chat: z.string().optional(),
  repo: z.string().optional(),
});

const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["code", "plain"]),
  path: z.string().optional(),
  group: z.string(),
  grows: growsId.optional(),
  links: linksSchema,
  addedAt: z.string(),
  /** The owner's "current priority" mark. Absent on projects tracked before the mark existed. */
  priority: z.boolean().optional(),
  prioritySince: z.string().optional(),
});

const trackedSchema = z.object({
  version: z.literal(1),
  projects: z.array(projectSchema),
});

export type TrackedProject = z.infer<typeof projectSchema>;
export type TrackedFile = z.infer<typeof trackedSchema>;

export async function loadTracked(): Promise<TrackedFile> {
  const raw = await readJson(FILE);
  if (raw === null) return { version: 1, projects: [] };
  return trackedSchema.parse(raw);
}

export async function saveTracked(file: TrackedFile): Promise<void> {
  await writeJsonAtomic(FILE, file);
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

export function realOrSelf(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}
