const KEY = "autoquest.extras.revealed";

type Store = Record<string, number>;

function read(): Store {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null) return {};
    const store: Store = {};
    for (const [id, value] of Object.entries(parsed)) if (typeof value === "number" && value > 0) store[id] = value;
    return store;
  } catch {
    return {};
  }
}

/** The highest extra level this browser has shown for a project. */
export function revealedLevel(projectId: string): number {
  return read()[projectId] ?? 0;
}

/** Remembers a revealed level. It never goes down. */
export function markRevealed(projectId: string, level: number): void {
  const store = read();
  if ((store[projectId] ?? 0) >= level) return;
  store[projectId] = level;
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* storage may be blocked; the extra then shows again at the next visit */
  }
}
