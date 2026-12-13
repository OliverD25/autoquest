import { appendText, readText } from "./data-home.js";
import type { GameEvent } from "./events.js";

const FILE = "events.jsonl";

export function sortEvents(events: GameEvent[]): GameEvent[] {
  return [...events].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

export async function loadEvents(): Promise<GameEvent[]> {
  const text = await readText(FILE);
  if (text === null) return [];
  const events = text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as GameEvent);
  return sortEvents(events);
}

/** The events whose id is not in `known` yet, each id once. */
export function onlyNewEvents(known: Iterable<GameEvent>, events: GameEvent[]): GameEvent[] {
  const seen = new Set<string>();
  for (const e of known) seen.add(e.id);
  const fresh: GameEvent[] = [];
  for (const e of events) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    fresh.push(e);
  }
  return fresh;
}

/** Appends the events that are not in the log yet and returns them. */
export async function appendEvents(events: GameEvent[]): Promise<GameEvent[]> {
  const fresh = onlyNewEvents(await loadEvents(), events);
  if (fresh.length > 0) await appendText(FILE, fresh.map((e) => `${JSON.stringify(e)}\n`).join(""));
  return fresh;
}
