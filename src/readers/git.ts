import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { GameEvent } from "../core/events.js";
import { resolveTracked } from "../core/path-guard.js";

const run = promisify(execFile);
const DAY_MS = 86_400_000;
const RECORD = "\x1e";
const FIELD = "\x1f";

function parseStat(line: string): { files: number; insertions: number; deletions: number } {
  const num = (re: RegExp) => Number(re.exec(line)?.[1] ?? 0);
  return { files: num(/(\d+) files? changed/), insertions: num(/(\d+) insertions?\(\+\)/), deletions: num(/(\d+) deletions?\(-\)/) };
}

export async function readGitEvents(projectId: string, sinceIso: string | null, now: Date = new Date()): Promise<GameEvent[]> {
  const root = await resolveTracked(projectId, ".");
  if (root === null) return [];
  const since = sinceIso ?? new Date(now.getTime() - 30 * DAY_MS).toISOString();
  let stdout: string;
  try {
    ({ stdout } = await run(
      "git",
      // --all: work often lands on other branches and worktrees first; ids are commit hashes, so nothing counts twice.
      ["log", "--all", "--reverse", `--since=${since}`, `--pretty=format:${RECORD}%H${FIELD}%P${FIELD}%cI${FIELD}%s`, "--shortstat", "--", "."],
      { cwd: root, maxBuffer: 64 * 1024 * 1024 },
    ));
  } catch {
    return [];
  }

  const events: GameEvent[] = [];
  for (const record of stdout.split(RECORD)) {
    if (!record.trim()) continue;
    const [head = "", ...rest] = record.split("\n");
    const [hash = "", parents = "", committed = "", subject = ""] = head.split(FIELD);
    if (!hash) continue;
    const stat = parseStat(rest.join("\n"));
    const title = subject.slice(0, 120);
    events.push({
      id: `git:${projectId}:${hash}`,
      projectId,
      kind: parents.trim().split(/\s+/).filter(Boolean).length > 1 ? "merge" : "commit",
      at: new Date(committed).toISOString(),
      title,
      data: { hash, subject: title, filesChanged: stat.files, insertions: stat.insertions, deletions: stat.deletions },
    });
  }
  return events;
}
