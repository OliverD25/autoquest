import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMyTasks, readMyTasks } from "../src/readers/records/my-tasks.js";
import { parseQueue, readQueue } from "../src/readers/records/queue.js";
import { parseRoadmap, readRoadmap } from "../src/readers/records/roadmap.js";
import { diffSnapshots, readRecordsSnapshot, type RecordsSnapshot } from "../src/readers/records/snapshot.js";
import { act, makeFolder, useSandbox } from "./helpers.js";

const box = useSandbox();

const ROADMAP = `# Roadmap

Project: Demo Shop
Current stage: 2: Engine core

## Goal plans

none yet

## Stage 2: Engine core

Status: current
Size: M
Goal: Build the core.
Scope:
- Thing one
Done when:
- ✅ First point holds (met 2026-12-13: PR #1, tests/a.test.ts)
- Second point
  that wraps onto a second line
- ✅ Third point (met 2026-12-14: proof (with parens))
Links: none

## Stage T1: Data track

Status: planned
Goal: Track data.
Done when:
- Only point

## Later, not planned

- idea

## Finished stages

## Stage 1: Design

Status: done, 2026-12-10
Goal: Design it.
Done when:
- ✅ Approved (met 2026-12-10: owner)

## Stage 0: Old idea

Status: dropped, because
Goal: Nope.
`;

const QUEUE = `# Queue

## Queue

### Q4. Git reader
- Stage: 2
- State: open
- Size: M
- Done when: tests pass

### Q5. Records reader
- Stage: 2
- State: claimed
- Size: L

## Done (last 14 days)

- 2026-12-13 · **Q1** Project skeleton · PR #1
- 2026-12-13 · **Q2** Data folder and tracked list
`;

const MYTASKS = `# My tasks

## Open

### 22. Approve the draft
- **State:** Ready to test
- **Kind:** decision · **Added:** 2026-12-01
- Steps: do it

### 24. One git command
- **State:** Wait: task 22
- **Kind:** click · **Added:** 2026-12-02

## Done

### 3. Old thing
- **State:** done
`;

async function trackWith(files: Record<string, string>) {
  const dir = makeFolder(box, "demo-shop");
  mkdirSync(join(dir, "docs"), { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, "docs", name), text);
  await act("project.track", { name: "Demo Shop", path: dir });
  return dir;
}

describe("roadmap parser", () => {
  const roadmap = parseRoadmap(ROADMAP);

  it("reads the header, stages and points", () => {
    expect(roadmap.project).toBe("Demo Shop");
    expect(roadmap.currentStageIds).toEqual(["2"]);
    expect(roadmap.stages.map((s) => [s.id, s.name, s.status, s.finished])).toEqual([
      ["2", "Engine core", "current", false],
      ["T1", "Data track", "planned", false],
      ["1", "Design", "done", true],
      ["0", "Old idea", "dropped", true],
    ]);
    const s2 = roadmap.stages[0];
    expect(s2?.goal).toBe("Build the core.");
    expect(s2?.points).toEqual([
      { text: "First point holds", met: true, metDate: "2026-12-13" },
      { text: "Second point that wraps onto a second line", met: false, metDate: null },
      { text: "Third point", met: true, metDate: "2026-12-14" },
    ]);
    expect(roadmap.stages[2]?.doneDate).toBe("2026-12-10");
  });

  it("reads tracks and none in the current stage line", () => {
    expect(parseRoadmap("Current stage: T1 (data), M1 (market)\n").currentStageIds).toEqual(["T1", "M1"]);
    expect(parseRoadmap("Current stage: none\n").currentStageIds).toEqual([]);
  });

  it("never throws on odd input", () => {
    expect(parseRoadmap("")).toEqual({ project: "", currentStageIds: [], stages: [] });
    expect(() => parseRoadmap("## Stage x\n\u0000\n- ✅")).not.toThrow();
  });
});

describe("queue and my-tasks parsers", () => {
  it("reads open and done queue tasks in file order", () => {
    expect(parseQueue(QUEUE)).toEqual({
      open: [
        { id: "Q4", name: "Git reader", state: "open", stage: "2", size: "M" },
        { id: "Q5", name: "Records reader", state: "claimed", stage: "2", size: "L" },
      ],
      done: [
        { id: "Q1", name: "Project skeleton", date: "2026-12-13" },
        { id: "Q2", name: "Data folder and tracked list", date: "2026-12-13" },
      ],
    });
    expect(parseQueue("garbage")).toEqual({ open: [], done: [] });
  });

  it("reads the open owner tasks and the numbers of a Done part", () => {
    expect(parseMyTasks(MYTASKS)).toEqual({
      open: [
        { number: 22, title: "Approve the draft", state: "Ready to test", kind: "decision", added: "2026-12-01", waiting: false },
        { number: 24, title: "One git command", state: "Wait: task 22", kind: "click", added: "2026-12-02", wait: "task 22", waiting: true },
      ],
      done: [3],
    });
    expect(parseMyTasks("")).toEqual({ open: [] });
  });
});

describe("readers through the path guard", () => {
  it("reads the files of a tracked project", async () => {
    await trackWith({ "roadmap.md": ROADMAP, "agents-tasks-queue.md": QUEUE, "my-tasks.md": MYTASKS });
    expect((await readRoadmap("demo-shop"))?.stages).toHaveLength(4);
    expect((await readQueue("demo-shop"))?.open).toHaveLength(2);
    expect((await readMyTasks("demo-shop"))?.open).toHaveLength(2);
    const snap = await readRecordsSnapshot("demo-shop");
    expect(snap.roadmap && snap.queue && snap.myTasks).toBeTruthy();
    expect(Number.isNaN(Date.parse(snap.takenAt))).toBe(false);
  });

  it("gives null for each missing file", async () => {
    await trackWith({ "roadmap.md": ROADMAP });
    const snap = await readRecordsSnapshot("demo-shop");
    expect(snap.roadmap).not.toBeNull();
    expect(snap.queue).toBeNull();
    expect(snap.myTasks).toBeNull();
  });
});

describe("diffSnapshots", () => {
  const snap = (roadmap: string | null, queue: string | null, mine: string | null, takenAt: string): RecordsSnapshot => ({
    goalPlans: null,
    roadmap: roadmap === null ? null : parseRoadmap(roadmap),
    queue: queue === null ? null : parseQueue(queue),
    myTasks: mine === null ? null : parseMyTasks(mine),
    takenAt,
  });

  const before = snap(ROADMAP, QUEUE, MYTASKS, "2026-12-14T08:00:00.000Z");

  it("gives no events on the first run", () => {
    expect(diffSnapshots("demo-shop", null, before)).toEqual([]);
  });

  it("gives no events when nothing changed", () => {
    expect(diffSnapshots("demo-shop", before, before)).toEqual([]);
  });

  it("finds a ticked point, a finished stage and a done queue task (closed owner tasks are bounties)", () => {
    const roadmap = ROADMAP.replace("- Second point\n  that wraps onto a second line", "- ✅ Second point that wraps onto a second line (met 2026-12-15: proof)")
      .replace("Status: planned", "Status: done, 2026-12-16");
    const queue = QUEUE.replace("## Done (last 14 days)\n", "## Done (last 14 days)\n\n- 2026-12-15 · **Q4** Git reader · PR #2");
    const mine = MYTASKS.replace(/### 22\.[\s\S]*?(?=### 24)/, "");
    const after = snap(roadmap, queue, mine, "2026-12-16T08:00:00.000Z");
    const events = diffSnapshots("demo-shop", before, after);
    expect(events.map((e) => e.kind)).toEqual(["stage_point_ticked", "stage_done", "queue_task_done"]);
    const [point, stage, queueTask] = events;
    expect(point?.at).toBe("2026-12-15T12:00:00.000Z");
    expect(point?.id).toMatch(/^point:demo-shop:2:[0-9a-f]{12}$/);
    expect(stage).toMatchObject({ id: "stage:demo-shop:T1", at: "2026-12-16T12:00:00.000Z" });
    expect(queueTask).toMatchObject({ id: "queue:demo-shop:Q4", at: "2026-12-15T12:00:00.000Z" });
    expect(diffSnapshots("demo-shop", before, after).map((e) => e.id)).toEqual(events.map((e) => e.id));
  });

  it("uses the snapshot time for a point without a met date", () => {
    const roadmap = ROADMAP.replace("- Second point", "- ✅ Second point");
    const events = diffSnapshots("demo-shop", before, snap(roadmap, QUEUE, MYTASKS, "2026-12-16T08:00:00.000Z"));
    expect(events[0]?.at).toBe("2026-12-16T08:00:00.000Z");
  });

  it("gives no events for a part that was missing before or is missing now", () => {
    const partial = snap(null, null, null, "2026-12-14T08:00:00.000Z");
    expect(diffSnapshots("demo-shop", partial, before)).toEqual([]);
    expect(diffSnapshots("demo-shop", before, partial)).toEqual([]);
  });
});

describe("older roadmap form", () => {
  it("reads #### headings, bold status, and finds the current stage without a header id", () => {
    const roadmap = parseRoadmap(
      [
        "Project: Demo Shop",
        "Current stage: two phases run now, side by side",
        "## Track C: Catalog",
        "#### C1: First feed",
        "Status: done, 2026-01-02",
        "#### C2: More feeds",
        "Status: **current** since 2026-01-03",
        "Goal: Many feeds.",
        "Done when:",
        "- ✅ Two feeds load (met 2026-01-05: PR #4)",
        "- Ten feeds load",
      ].join("\n"),
    );
    expect(roadmap.stages.map((st) => st.id)).toEqual(["C1", "C2"]);
    expect(roadmap.currentStageIds).toEqual(["C2"]);
    expect(roadmap.stages[1]?.points.map((pt) => pt.met)).toEqual([true, false]);
  });
});

describe("snapshot diff, new stage", () => {
  it("gives no events for a stage that the previous snapshot did not have", () => {
    const stage = (id: string) => parseRoadmap(`## Stage ${id}: Old work\nStatus: done, 2026-01-02\nDone when:\n- ✅ It works (met 2026-01-02: PR #1)\n`).stages;
    const snap = (stages: ReturnType<typeof stage>): RecordsSnapshot => ({
      goalPlans: null,
      roadmap: { project: "Demo", currentStageIds: [], stages },
      queue: null,
      myTasks: null,
      takenAt: "2026-02-01T10:00:00.000Z",
    });
    expect(diffSnapshots("demo", snap(stage("1")), snap([...stage("1"), ...stage("2")]))).toEqual([]);
  });
});
