import type { GameState } from "./types.js";

export const IDLE_DAYS = 7;

export function percent(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((value / total) * 100)));
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function safeHref(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function projectName(state: GameState, id: string | null): string {
  if (id === null) return "";
  return state.projects.find((p) => p.id === id)?.name ?? "";
}

export function groupName(state: GameState, id: string): string {
  return state.groups.find((g) => g.id === id)?.name ?? id;
}

export function visibleProjects(state: GameState, filter: string | null) {
  return filter === null ? state.projects : state.projects.filter((p) => p.group === filter);
}

const GROWS_LABELS: Record<string, string> = { tower: "Tower", tree: "Tree", rocket: "Rocket", castle: "Castle", ship: "Ship" };

export function growsLabel(grows: string): string {
  return GROWS_LABELS[grows] ?? grows;
}
