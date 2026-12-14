export type Route = "main" | "world" | "session";

export const ROUTES: Array<{ route: Route; hash: string; label: string }> = [
  { route: "main", hash: "#/", label: "Main" },
  { route: "world", hash: "#/world", label: "World" },
  { route: "session", hash: "#/session", label: "Session" },
];

export function currentRoute(hash = location.hash): Route {
  if (hash.startsWith("#/world")) return "world";
  if (hash.startsWith("#/session")) return "session";
  return "main";
}

export function onRouteChange(handler: (route: Route) => void): void {
  window.addEventListener("hashchange", () => handler(currentRoute()));
}
