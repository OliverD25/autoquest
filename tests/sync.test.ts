import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stateSchema, type GameState } from "../src/core/state-schema.js";
import { runCli } from "../src/doors/cli.js";
import { act, commit, git, homeHas, makeFolder, useSandbox, type Sandbox } from "./helpers.js";

const box = useSandbox();

const NOW = new Date(2026, 11, 14, 12, 0, 0);
const LATER = new Date(2026, 11, 14, 13, 0, 0);

const roadmap = (ticked: boolean) => `Project: Demo Shop
Current stage: 2: Engine core

## Stage 2: Engine core

Status: current
Goal: Build the core.
Done when:
- ${ticked ? "✅ " : ""}First point${ticked ? " (met 2026-12-14: proof)" : ""}
- Second point
`;

async function fixture(b: Sandbox, name = "demo-shop") {
  const dir = makeFolder(b, name);
  git(dir, ["init", "-q", "-b", "main"]);
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "docs", "roadmap.md"), roadmap(false));
  commit(dir, "a.txt", "1\n", "Add a", "2026-12-10T12:00:00Z");
  commit(dir, "b.txt", "2\n", "Add b", "2026-12-11T12:00:00Z");
  await act("project.track", { name, path: dir }, false, NOW);
  return dir;
}

const sync = (dryRun = false, now = NOW) => act("sync.run", {}, dryRun, now);
const data = (r: Awaited<ReturnType<typeof sync>>) =>
  (r.result.ok ? r.result.data : null) as {
    newEvents: number;
    xpGained: number;
    stateChanged: boolean;
    skipped: Array<{ projectId: string; reason: string }>;
    notes: string[];
  };
const readState = () => JSON.parse(readFileSync(join(box.home, "state.json"), "utf8")) as GameState;
const bytes = (file: string) => readFileSync(join(box.home, file), "utf8");

describe("sync.run", () => {
  it("the first sync writes a state that passes the schema, and notes the first sync", async () => {
    await fixture(box);
    const r = await sync();
    expect(r.exitCode).toBe(0);
    expect(data(r)).toMatchObject({ newEvents: 2, xpGained: 10, stateChanged: true, skipped: [] });
    expect(data(r).notes).toHaveLength(1);
    expect(data(r).notes[0]).toContain("demo-shop");
    expect(r.result.ok && r.result.changes.map((c) => c.entity)).toEqual(["event", "event", "state"]);
    const state = stateSchema.parse(readState());
    expect(state).toMatchObject({ asOf: "2026-12-14", player: { xp: 10 } });
    expect(state.projects[0]).toMatchObject({ id: "demo-shop", xp: 10, nextStep: { text: "First point" } });
    expect(homeHas(box, "snapshots/demo-shop.json")).toBe(true);
    expect(JSON.parse(bytes("sync.json"))).toEqual({ lastSyncAt: NOW.toISOString() });
  });

  it("a second sync with no changes finds nothing and leaves state.json byte-identical", async () => {
    await fixture(box);
    await sync();
    const before = bytes("state.json");
    const r = await sync(false, LATER);
    expect(data(r)).toMatchObject({ newEvents: 0, xpGained: 0, stateChanged: false, notes: [] });
    expect(r.result.ok && r.result.changes).toEqual([]);
    expect(bytes("state.json")).toBe(before);
  });

  it("ticking a point in the roadmap gives one stage_point_ticked event and more XP", async () => {
    const dir = await fixture(box);
    await sync();
    writeFileSync(join(dir, "docs", "roadmap.md"), roadmap(true));
    const r = await sync(false, LATER);
    expect(data(r)).toMatchObject({ newEvents: 1, xpGained: 120, stateChanged: true });
    const events = bytes("events.jsonl").trim().split("\n").map((l) => JSON.parse(l));
    expect(events.filter((e) => e.kind === "stage_point_ticked")).toHaveLength(1);
    const state = readState();
    expect(state.player.xp).toBe(130);
    expect(state.projects[0]?.currentStage).toMatchObject({ pointsMet: 1, pointsTotal: 2 });
    expect(state.projects[0]?.nextStep).toEqual({ text: "Second point", reason: "stage point 2 of 2" });
    const again = await sync(false, LATER);
    expect(data(again).newEvents).toBe(0);
  });

  it("an own task added and closed through the actions shows in tasks.doneToday with its XP", async () => {
    await fixture(box);
    await act("task.add", { title: "Call the plumber", minutes: "20" }, false, NOW);
    await act("task.done", { id: "t1" }, false, NOW);
    const r = await sync();
    expect(data(r).newEvents).toBe(3);
    const state = readState();
    expect(state.tasks.doneToday).toEqual([
      { id: "t1", title: "Call the plumber", group: "life", projectId: null, due: null, minutes: 20, xp: 30 },
    ]);
    expect(state.groups.find((g) => g.id === "life")?.xp).toBe(30);
  });

  it("--dry-run computes the result and writes nothing", async () => {
    await fixture(box);
    const dry = await sync(true);
    expect(dry.result.ok && dry.result.dry_run).toBe(true);
    expect(data(dry)).toMatchObject({ newEvents: 2, xpGained: 10, stateChanged: true });
    for (const file of ["events.jsonl", "state.json", "sync.json", "snapshots/demo-shop.json"]) {
      expect(homeHas(box, file), file).toBe(false);
    }
    await sync();
    const files = ["events.jsonl", "state.json", "sync.json", "snapshots/demo-shop.json"];
    const before = files.map(bytes);
    const dir = join(box.work, "demo-shop");
    commit(dir, "c.txt", "3\n", "Add c", "2026-12-12T12:00:00Z");
    const dry2 = await sync(true, LATER);
    expect(data(dry2)).toMatchObject({ newEvents: 1, stateChanged: true });
    expect(files.map(bytes)).toEqual(before);
  });

  it("skips a project whose folder is gone and goes on with the others", async () => {
    await fixture(box);
    const gone = makeFolder(box, "gone-app");
    await act("project.track", { name: "Gone App", path: gone }, false, NOW);
    rmSync(gone, { recursive: true, force: true });
    const r = await sync();
    expect(r.exitCode).toBe(0);
    expect(data(r).skipped).toHaveLength(1);
    expect(data(r).skipped[0]).toMatchObject({ projectId: "gone-app" });
    expect(data(r).skipped[0]?.reason).toBeTruthy();
    expect(data(r).newEvents).toBe(2);
    expect(readState().projects.map((p) => p.id)).toEqual(["demo-shop", "gone-app"]);
  });

  it("never reads a folder that is not tracked", async () => {
    await fixture(box);
    const other = makeFolder(box, "untracked-app");
    git(other, ["init", "-q", "-b", "main"]);
    commit(other, "x.txt", "x\n", "Secret commit", "2026-12-12T12:00:00Z");
    await sync();
    expect(bytes("events.jsonl")).not.toContain("Secret commit");
    expect(bytes("state.json")).not.toContain("untracked-app");
  });

  it("refuses to follow a link out of a tracked project", async (ctx) => {
    const dir = await fixture(box);
    const other = makeFolder(box, "elsewhere");
    writeFileSync(join(other, "roadmap.md"), roadmap(true));
    rmSync(join(dir, "docs"), { recursive: true });
    try {
      symlinkSync(other, join(dir, "docs"), "junction");
    } catch (err) {
      ctx.skip(`this OS refused to create a symlink: ${(err as Error).message}`);
    }
    const r = await sync();
    expect(data(r).skipped.map((s) => s.projectId)).toEqual(["demo-shop"]);
    expect(homeHas(box, "snapshots/demo-shop.json")).toBe(false);
  });

  it("plain projects are not read and do not fail the sync", async () => {
    await act("project.track", { name: "Kitchen", group: "life" }, false, NOW);
    const r = await sync();
    expect(data(r)).toMatchObject({ newEvents: 0, skipped: [] });
    expect(readState().projects[0]).toMatchObject({ id: "kitchen", kind: "plain", stats: null });
  });
});

describe("state.show and the short CLI form", () => {
  const run = async (argv: string[]) => {
    const out: string[] = [];
    const code = await runCli(argv, { write: (s) => out.push(s), json: true });
    return { code, out: out.join("\n") };
  };

  it("state.show refuses before the first sync and returns the state after it", async () => {
    await fixture(box);
    const before = await act("state.show");
    expect(before.exitCode).toBe(2);
    expect(before.result.ok === false && before.result.error.message).toContain("sync");
    await sync();
    const after = await act("state.show");
    expect(after.result.ok && (after.result.data as GameState).schemaVersion).toBe(1);
  });

  it("`autoquest sync` works like `autoquest sync run`", async () => {
    await fixture(box);
    const short = await run(["sync", "--dry-run"]);
    expect(short.code).toBe(0);
    expect(JSON.parse(short.out)).toMatchObject({ ok: true, action: "sync.run", dry_run: true });
    const long = await run(["sync", "run", "--dry-run"]);
    expect(JSON.parse(long.out)).toMatchObject({ action: "sync.run", dry_run: true });
    expect(homeHas(box, "state.json")).toBe(false);
  });
});
