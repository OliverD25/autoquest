import { readdir, readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { loadTracked } from "./tracked.js";

export class PathRefusedError extends Error {
  constructor(
    readonly reason: "unknown_project" | "plain_project" | "outside_root",
    message: string,
  ) {
    super(message);
    this.name = "PathRefusedError";
  }
}

function isInside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function isMissing(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

async function realRoot(projectId: string): Promise<string> {
  const project = (await loadTracked()).projects.find((p) => p.id === projectId);
  if (!project) throw new PathRefusedError("unknown_project", `Project "${projectId}" is not on the tracked list.`);
  if (project.path === undefined) {
    throw new PathRefusedError("plain_project", `Project "${projectId}" has no folder to read.`);
  }
  try {
    return await realpath(project.path);
  } catch (err) {
    if (isMissing(err)) throw new PathRefusedError("outside_root", `The folder of project "${projectId}" is gone.`);
    throw err;
  }
}

/** Real path of the target inside the project, or null when it does not exist. Refuses anything that leaves the root. */
export async function resolveTracked(projectId: string, relativePath: string): Promise<string | null> {
  const root = await realRoot(projectId);
  const candidate = resolve(root, relativePath);
  if (!isInside(root, candidate)) {
    throw new PathRefusedError("outside_root", `"${relativePath}" is outside project "${projectId}".`);
  }
  let current = candidate;
  for (;;) {
    try {
      const real = await realpath(current);
      if (!isInside(root, real)) {
        throw new PathRefusedError("outside_root", `"${relativePath}" leads outside project "${projectId}".`);
      }
      return current === candidate ? real : null;
    } catch (err) {
      if (err instanceof PathRefusedError || !isMissing(err)) throw err;
      const parent = resolve(current, "..");
      if (parent === current) return null;
      current = parent;
    }
  }
}

export async function readTrackedFile(projectId: string, relativePath: string): Promise<string | null> {
  const real = await resolveTracked(projectId, relativePath);
  if (real === null) return null;
  try {
    return await readFile(real, "utf8");
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

export async function listTrackedDir(projectId: string, relativePath: string): Promise<string[]> {
  const real = await resolveTracked(projectId, relativePath);
  if (real === null) return [];
  try {
    return await readdir(real);
  } catch (err) {
    if (isMissing(err)) return [];
    throw err;
  }
}
