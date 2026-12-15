import { stat } from "node:fs/promises";
import { listTrackedDir, resolveTracked } from "./path-guard.js";

export const SKIP_DIRS: ReadonlySet<string> = new Set(["node_modules", ".git", "dist", "build"]);
export const MAX_FILES = 2000;

export const hasWildcard = (glob: string): boolean => /[*?{]/.test(glob);

const clean = (glob: string) => glob.replaceAll("\\", "/").replace(/^\.\//, "");

/** A simple glob: * ? ** and {a,b}. */
export function globToRegExp(glob: string): RegExp {
  const g = clean(glob);
  let out = "";
  let depth = 0;
  for (let i = 0; i < g.length; i++) {
    const c = g[i]!;
    if (c === "*") {
      if (g[i + 1] === "*") {
        i++;
        if (g[i + 1] === "/") {
          i++;
          out += "(?:.*/)?";
        } else out += ".*";
      } else out += "[^/]*";
    } else if (c === "?") out += "[^/]";
    else if (c === "{") {
      depth++;
      out += "(?:";
    } else if (c === "}" && depth > 0) {
      depth--;
      out += ")";
    } else if (c === "," && depth > 0) out += "|";
    else out += c.replace(/[.+^$()|[\]\\{}]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

/** The folder part before the first wildcard, where the walk can start. */
function staticPrefix(glob: string): string {
  const parts = clean(glob).split("/");
  const fixed: string[] = [];
  for (const p of parts.slice(0, -1)) {
    if (hasWildcard(p)) break;
    fixed.push(p);
  }
  return fixed.join("/");
}

/** Relative paths (with "/") of the files of a tracked project that match one of the globs. Reads only through the path guard. */
export async function findFiles(projectId: string, globs: string[], cap = MAX_FILES): Promise<string[]> {
  const matchers = globs.map(globToRegExp);
  const starts = [...new Set(globs.map((g) => (globs.length > 1 ? "" : staticPrefix(g))))];
  const found: string[] = [];
  let seen = 0;
  const walk = async (dir: string): Promise<void> => {
    for (const entry of (await listTrackedDir(projectId, dir)).sort()) {
      if (seen >= cap) return;
      if (SKIP_DIRS.has(entry)) continue;
      const rel = dir === "" ? entry : `${dir}/${entry}`;
      const real = await resolveTracked(projectId, rel);
      if (real === null) continue;
      const info = await stat(real).catch(() => null);
      if (info === null) continue;
      if (info.isDirectory()) await walk(rel);
      else if (info.isFile()) {
        seen++;
        if (matchers.some((m) => m.test(rel))) found.push(rel);
      }
    }
  };
  for (const start of starts) await walk(start);
  return found;
}
