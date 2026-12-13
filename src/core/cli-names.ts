import type { ActionEntry } from "./action.js";

export function kebab(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** The words of the CLI command, for example ["project", "track"]. */
export function cliPathOf(entry: Pick<ActionEntry, "name" | "cliPath">): string[] {
  return (entry.cliPath ?? entry.name.replace(".", " ")).split(" ");
}
