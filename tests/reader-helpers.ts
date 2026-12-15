import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach } from "vitest";
import { act, commit, git, makeFolder, type Sandbox } from "./helpers.js";
import { setOutsideForTests } from "../src/readers/outside.js";

afterEach(() => setOutsideForTests(null));

export const NOW = new Date(2026, 11, 14, 12, 0, 0);
export const LATER = new Date(2026, 11, 16, 12, 0, 0);

export async function trackedRepo(box: Sandbox, name: string, links: { repo?: string; notionDesk?: string }) {
  const dir = makeFolder(box, name);
  git(dir, ["init", "-q", "-b", "main"]);
  writeFileSync(join(dir, "README.md"), "x\n");
  commit(dir, "a.txt", "1\n", "Add a", "2026-12-10T12:00:00Z");
  await act("project.track", { name, path: dir, ...links }, false, NOW);
  return dir;
}

export type SyncData = { newEvents: number; notes: string[]; skipped: Array<{ projectId: string; reason: string }> };
export const syncData = (r: Awaited<ReturnType<typeof act>>) => (r.result.ok ? r.result.data : null) as SyncData;

export const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
