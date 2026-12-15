import { LIFE, type Focus } from "./world/focus.js";

export type Route = "main" | "world" | "bounties" | "session" | "character";

export const ROUTES: Array<{ route: Route; hash: string; label: string }> = [
  { route: "main", hash: "#/", label: "Main" },
  { route: "world", hash: "#/world", label: "World" },
  { route: "bounties", hash: "#/bounties", label: "Bounties" },
  { route: "session", hash: "#/session", label: "Session" },
  { route: "character", hash: "#/character", label: "Character" },
];

export function currentRoute(hash = location.hash): Route {
  if (hash.startsWith("#/world")) return "world";
  if (hash.startsWith("#/bounties")) return "bounties";
  if (hash.startsWith("#/session")) return "session";
  if (hash.startsWith("#/character")) return "character";
  return "main";
}

export function onRouteChange(handler: (route: Route) => void): void {
  window.addEventListener("hashchange", () => handler(currentRoute()));
}

/** Where a World address points: the life map, one group or one project. The ids are not checked here. */
export type WorldTarget = { kind: "life" } | { kind: "group"; id: string } | { kind: "project"; id: string };

export function parseWorldTarget(hash: string): WorldTarget {
  const match = /^#\/world\/(group|project)\/([^/?]+)\/?$/.exec(hash);
  if (!match) return { kind: "life" };
  try {
    return { kind: match[1] as "group" | "project", id: decodeURIComponent(match[2] ?? "") };
  } catch {
    return { kind: "life" };
  }
}

export function worldHash(target: WorldTarget): string {
  return target.kind === "life" ? "#/world" : `#/world/${target.kind}/${encodeURIComponent(target.id)}`;
}

export const groupHref = (id: string): string => worldHash({ kind: "group", id });
export const projectHref = (id: string): string => worldHash({ kind: "project", id });

export function focusHash(focus: Focus): string {
  if (focus.level === "life") return worldHash({ kind: "life" });
  return focus.level === "group" ? groupHref(focus.groupId) : projectHref(focus.projectId);
}

/** The zoom level an address asks for. An id that does not exist falls back to the life map. */
export function resolveFocus(target: WorldTarget, groups: Array<{ id: string }>, projects: Array<{ id: string; group: string }>): Focus {
  if (target.kind === "group") return groups.some((g) => g.id === target.id) ? { level: "group", groupId: target.id } : LIFE;
  if (target.kind === "project") {
    const project = projects.find((p) => p.id === target.id);
    return project && groups.some((g) => g.id === project.group) ? { level: "project", groupId: project.group, projectId: project.id } : LIFE;
  }
  return LIFE;
}
