import { z } from "zod";
import { readJson, writeJsonAtomic } from "./data-home.js";
import { pickQuests, type Quest } from "./quests.js";
import type { GameState } from "./state-schema.js";
import type { TrackedProject } from "./tracked.js";
import { daysBetween, localDate } from "./time.js";

const FILE = "nudges.json";
const KEEP = 60;
const MAX_CHARS = 400;
const ALSO_MAX = 3;

const nudgesSchema = z.object({
  version: z.literal(1),
  sent: z.array(z.object({ day: z.string(), projectId: z.string(), at: z.string() })),
});
export type NudgesFile = z.infer<typeof nudgesSchema>;

export type IdleProject = { id: string; name: string; idleDays: number };

export async function loadNudges(): Promise<NudgesFile> {
  const raw = await readJson(FILE);
  return raw === null ? { version: 1, sent: [] } : nudgesSchema.parse(raw);
}

export async function saveNudge(file: NudgesFile, entry: NudgesFile["sent"][number]): Promise<void> {
  await writeJsonAtomic(FILE, { version: 1, sent: [...file.sent, entry].slice(-KEEP) });
}

/**
 * Idle projects, most idle first. The clock starts at the newest event, or at the day the
 * project was tracked when it has none. A project with no quest is never named.
 */
export function findIdle(
  state: GameState,
  tracked: TrackedProject[],
  options: { days: number; minutes: number },
): Array<IdleProject & { quest: Quest }> {
  const added = new Map(tracked.map((p) => [p.id, p.addedAt]));
  const quests = pickQuests(state, { minutes: options.minutes, limit: 1000 });
  const out: Array<IdleProject & { quest: Quest }> = [];
  for (const p of state.projects) {
    const since = p.lastEvent?.at ?? added.get(p.id);
    if (since === undefined) continue;
    const idleDays = Math.max(0, daysBetween(localDate(new Date(since)), state.asOf));
    if (idleDays < options.days) continue;
    const quest = quests.find((q) => q.projectId === p.id);
    if (quest === undefined) continue;
    out.push({ id: p.id, name: p.name, idleDays, quest });
  }
  return out.sort((a, b) => b.idleDays - a.idleDays || a.id.localeCompare(b.id));
}

const cut = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 3)}...`);

export function buildMessage(idle: Array<IdleProject & { quest: Quest }>, minutes: number): string {
  const [top, ...others] = idle;
  if (top === undefined) return "";
  const lines = [
    `AutoQuest: ${cut(top.name, 60)} has been quiet for ${top.idleDays} days.`,
    `Quest (${minutes} min): ${cut(top.quest.title, 160)}`,
    ...(top.quest.why === "" ? [] : [`Why: ${cut(top.quest.why, 80)}`]),
  ];
  if (others.length > 0) {
    lines.push(`Also quiet: ${others.slice(0, ALSO_MAX).map((o) => `${cut(o.name, 40)} (${o.idleDays} d)`).join(", ")}`);
  }
  return cut(lines.join("\n"), MAX_CHARS);
}
