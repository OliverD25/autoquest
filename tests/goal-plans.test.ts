import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.js";
import { scoreEvents, sumStats } from "../src/core/scoring.js";
import { buildState } from "../src/core/state.js";
import { parseGoalPlan, readGoalPlans, type GoalPlan } from "../src/readers/records/goal-plans.js";
import { diffSnapshots, readRecordsSnapshot, type RecordsSnapshot } from "../src/readers/records/snapshot.js";
import { act, makeFolder, useSandbox } from "./helpers.js";

const box = useSandbox();

const plan = (over: { status?: string; tasks?: boolean; metSecond?: boolean } = {}) => `# Goal plan G3 'Shop takes real orders'

> **${over.status ?? "🟡 Active"}** · **1 of 3 tasks done** · \`▓▓░░░░░░░░\` 33%
> **Goal:** A buyer pays and the order arrives.
> **Now:** Q2
> Made 2026-11-30 in a Q&A with the user

## Done when

| | Point | Proof or what is missing |
|---|---|---|
| ✅ | Checkout works | PR #12 |
| ${over.metSecond ? "✅" : "⬜"} | Orders reach the desk | not yet |

## Tasks
${
  over.tasks === false
    ? ""
    : `| | Task | Stage | Moves stage point | Size | State |
|---|---|---|---|---|---|
| ✅ | **Q1** cart | 2 | 1 | S | merged |
| ⬜ | **Q2** pay | 2 | 2 | M | open |
| ⬜ | **Q3** mail | 2 | 2 | S | open |
`
}`;

describe("parseGoalPlan", () => {
  it("reads id, name, goal, points and task counts", () => {
    expect(parseGoalPlan(plan())).toEqual({
      id: "G3",
      name: "Shop takes real orders",
      status: "active",
      goal: "A buyer pays and the order arrives.",
      points: [
        { text: "Checkout works", met: true },
        { text: "Orders reach the desk", met: false },
      ],
      tasksDone: 1,
      tasksTotal: 3,
    });
  });

  it("reads every status word", () => {
    const cases: Array<[string, string]> = [
      ["🟡 Active", "active"],
      ["⏳ Waiting since 2026-12-01", "waiting"],
      ["⏸ Paused 2026-12-01", "paused"],
      ["✅ Finished 2026-12-01", "finished"],
      ["Closed 2026-12-01", "closed"],
      ["Closed partly 2026-12-01", "closed"],
      ["Dropped 2026-12-01", "dropped"],
      ["Something else", "unknown"],
    ];
    for (const [word, status] of cases) expect(parseGoalPlan(plan({ status: word })).status, word).toBe(status);
  });

  it("falls back to the quoted task numbers without a table", () => {
    const p = parseGoalPlan(plan({ tasks: false }));
    expect([p.tasksDone, p.tasksTotal]).toEqual([1, 3]);
  });

  it("never throws on odd input", () => {
    expect(parseGoalPlan("")).toMatchObject({ id: "", status: "unknown", points: [], tasksTotal: 0 });
    expect(() => parseGoalPlan("| | |\n> > >\n## Done when\n|||\n\u0000")).not.toThrow();
  });
});

describe("readGoalPlans", () => {
  it("is null without a folder and lists the plans with one", async () => {
    const dir = makeFolder(box, "demo-shop");
    await act("project.track", { name: "Demo Shop", path: dir });
    expect(await readGoalPlans("demo-shop")).toBeNull();
    mkdirSync(join(dir, "docs", "goal-plans"), { recursive: true });
    expect(await readGoalPlans("demo-shop")).toEqual([]);
    writeFileSync(join(dir, "docs", "goal-plans", "2026-11-30-g3-shop.md"), plan());
    writeFileSync(join(dir, "docs", "goal-plans", "notes.txt"), "ignore me");
    writeFileSync(join(dir, "docs", "goal-plans", "junk.md"), "no heading");
    const plans = await readGoalPlans("demo-shop");
    expect(plans?.map((p) => p.id)).toEqual(["G3"]);
    expect((await readRecordsSnapshot("demo-shop")).goalPlans).toHaveLength(1);
  });
});

describe("goal plan events, scoring and state", () => {
  const snap = (goalPlans: GoalPlan[] | null, takenAt = "2026-12-14T08:00:00.000Z"): RecordsSnapshot => ({
    roadmap: null,
    queue: null,
    myTasks: null,
    goalPlans,
    takenAt,
  });
  const before = snap([parseGoalPlan(plan())]);

  it("gives no events on the first run, for a missing part or a plan not seen before", () => {
    const after = snap([parseGoalPlan(plan({ metSecond: true }))]);
    expect(diffSnapshots("demo-shop", null, after)).toEqual([]);
    expect(diffSnapshots("demo-shop", snap(null), after)).toEqual([]);
    expect(diffSnapshots("demo-shop", snap([]), after)).toEqual([]);
  });

  it("finds a met point and a finished plan once", () => {
    const after = snap([parseGoalPlan(plan({ metSecond: true, status: "✅ Finished 2026-12-15" }))], "2026-12-16T08:00:00.000Z");
    const events = diffSnapshots("demo-shop", before, after);
    expect(events.map((e) => e.kind)).toEqual(["goal_point_met", "goal_plan_finished"]);
    expect(events[0]).toMatchObject({ title: "Orders reach the desk", at: "2026-12-16T08:00:00.000Z" });
    expect(events[0]?.id).toMatch(/^goalpoint:demo-shop:G3:[0-9a-f]{12}$/);
    expect(events[1]?.id).toBe("goal:demo-shop:G3");
    expect(diffSnapshots("demo-shop", after, after)).toEqual([]);
  });

  it("pays 150 for a point and 600 for the boss win (900 cut by the daily cap), with ship stat points", () => {
    const ev = (kind: GameEvent["kind"], day: number): GameEvent => ({ id: kind, projectId: "p", kind, at: `2026-03-0${day}T12:00:00.000Z`, title: kind, data: {} });
    const scored = scoreEvents([ev("goal_point_met", 1), ev("goal_plan_finished", 5)]);
    expect(scored.map((s) => s.baseXp)).toEqual([150, 600]);
    expect(sumStats(scored)).toEqual({ build: 0, plan: 0, ship: 25, tend: 0 });
  });

  it("builds bosses for active plans and puts the plan point first in the next step", () => {
    const NOW = new Date(2026, 11, 14, 12, 0, 0);
    const base = {
      projects: [
        { id: "demo-shop", name: "Demo Shop", kind: "code" as const, path: "/x", group: "software", links: {}, addedAt: NOW.toISOString() },
        { id: "other", name: "Other", kind: "code" as const, path: "/y", group: "software", links: {}, addedAt: NOW.toISOString() },
      ],
      groups: [{ id: "software", name: "Software", addedAt: NOW.toISOString() }],
      events: [],
      tasks: [],
    };
    const paused = snap([parseGoalPlan(plan({ status: "Paused 2026-12-01" }))]);
    const state = buildState({ ...base, snapshots: { "demo-shop": before, other: paused } }, NOW);
    expect(state.bosses).toEqual([
      {
        projectId: "demo-shop",
        planId: "G3",
        name: "Shop takes real orders",
        goal: "A buyer pays and the order arrives.",
        pointsMet: 1,
        pointsTotal: 2,
        tasksDone: 1,
        tasksTotal: 3,
      },
    ]);
    expect(state.projects[0]?.nextStep).toEqual({ text: "Orders reach the desk", reason: "goal plan G3" });
    expect(state.projects[1]?.nextStep).toBeNull();
    expect("boss" in state).toBe(false);
    expect(buildState({ ...base, snapshots: {} }, NOW).bosses).toEqual([]);
  });
});

describe("old saved snapshots", () => {
  it("a snapshot saved without goalPlans loads with null, so its first run gives no goal events", async () => {
    const { writeJsonAtomic } = await import("../src/core/data-home.js");
    const { loadSnapshot } = await import("../src/core/snapshot-store.js");
    await writeJsonAtomic("snapshots/old-app.json", { roadmap: null, queue: null, myTasks: null, takenAt: "2026-12-01T00:00:00.000Z" });
    const prev = await loadSnapshot("old-app");
    expect(prev?.goalPlans).toBeNull();
    const next: RecordsSnapshot = { roadmap: null, queue: null, myTasks: null, goalPlans: [parseGoalPlan(plan({ status: "✅ Finished 2026-12-02" }))], takenAt: "2026-12-14T08:00:00.000Z" };
    expect(diffSnapshots("old-app", prev, next)).toEqual([]);
  });
});
