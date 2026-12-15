import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { registry } from "../src/core/registry.js";
import { runAction } from "../src/core/run.js";
import type { GameState } from "../src/core/state-schema.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEMO_PROJECT = join(root, "examples", "demo-project");
export const DEMO_BLOG = join(root, "examples", "demo-blog");

async function act(name: string, input: Record<string, unknown>, now: Date) {
  const entry = registry.find((e) => e.name === name);
  if (!entry) throw new Error(`no action ${name}`);
  const { result, exitCode } = await runAction(entry, input, { dryRun: false, door: "demo", now });
  if (!result.ok) throw new Error(`${name} failed (${exitCode}): ${result.error.message}`);
  return result.data;
}

/** Runs the demo in a temp copy of examples/demo-home. Nothing is written inside the repo. */
export type DemoReader = { id: string; title: string; needs: string; on: boolean; reason?: string };

export async function runDemo(now: Date = new Date()): Promise<{ home: string; state: GameState; syncs: unknown[]; readers: DemoReader[] }> {
  const home = mkdtempSync(join(tmpdir(), "autoquest-demo-"));
  cpSync(join(root, "examples", "demo-home"), home, { recursive: true });
  const saved = { home: process.env.AUTOQUEST_HOME, ceiling: process.env.GIT_CEILING_DIRECTORIES };
  process.env.AUTOQUEST_HOME = home;
  // The demo project sits inside this repo; the ceiling stops git from reading this repo's own history as the demo's.
  process.env.GIT_CEILING_DIRECTORIES = dirname(DEMO_PROJECT);
  try {
    await act("project.track", { name: "Demo Shop", path: DEMO_PROJECT, group: "software" }, now);
    await act("project.track", { name: "Demo Blog", path: DEMO_BLOG, group: "software" }, now);
    // Demo Shop is a current priority: its new events give 25% more XP.
    await act("project.priority", { id: "demo-shop", on: true }, now);
    // One shared tool born in Demo Shop: the blog has the proof file (a proven use), a side project is not tracked.
    await act("tool.add", { id: "pocket-kit", name: "Pocket kit", home: "demo-shop", ruleFile: "kit/index.js" }, now);
    await act("tool.use", { id: "pocket-kit", project: "demo-blog" }, now);
    await act("tool.use", { id: "pocket-kit", name: "Side quest" }, now);
    // A second tool at level 0: it is used by Demo Shop, but no proof file exists there yet.
    await act("tool.add", { id: "chart-widget", name: "Chart widget", home: "demo-blog", ruleFile: "charts/index.js" }, now);
    await act("tool.use", { id: "chart-widget", project: "demo-shop" }, now);
    const first = await act("sync.run", {}, now);
    // Claude's rating of one bounty: a key task, because the first order waits for it.
    await act("bounty.rate", { project: "demo-shop", number: 1, value: 5, minutes: 10, reason: "the first test order waits for it", unlocks: "the first test order", key: true, by: "judge" }, now);
    const syncs = [first, await act("sync.run", {}, now), await act("sync.run", {}, now)];
    const state = (await act("state.show", {}, now)) as GameState;
    const readers = ((await act("reader.list", {}, now)) as { readers: DemoReader[] }).readers;
    return { home, state, syncs, readers };
  } finally {
    for (const [key, value] of [
      ["AUTOQUEST_HOME", saved.home],
      ["GIT_CEILING_DIRECTORIES", saved.ceiling],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
