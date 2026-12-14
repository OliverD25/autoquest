import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.js";
import { buildState, type StateInput } from "../src/core/state.js";
import { stateJsonSchemaText, stateSchema } from "../src/core/state-schema.js";
import type { Task } from "../src/core/tasks.js";
import { parseMyTasks } from "../src/readers/records/my-tasks.js";
import { parseQueue } from "../src/readers/records/queue.js";
import { parseRoadmap } from "../src/readers/records/roadmap.js";
import type { RecordsSnapshot } from "../src/readers/records/snapshot.js";

const NOW = new Date(2026, 11, 14, 12, 0, 0);
const day = (d: number, h = 12) => new Date(2026, 11, d, h, 0, 0).toISOString();

const ROADMAP = `Project: Demo Shop
Current stage: 9: Gone, 2: Engine core

## Stage 2: Engine core

Status: current
Goal: Build the core.
Done when:
- ✅ First point (met 2026-12-13: proof)
- Second point
- Third point
`;

function snapshot(over: Partial<RecordsSnapshot> = {}): RecordsSnapshot {
  return {
    goalPlans: null,
    roadmap: parseRoadmap(ROADMAP),
    queue: parseQueue("## Queue\n\n### Q1. Waiting thing\n- State: blocked\n\n### Q2. Ready thing\n- State: ready\n"),
    myTasks: parseMyTasks("## Open\n\n### 7. Approve it\n- **State:** open\n- **Kind:** decision · **Added:** 2026-12-01\n"),
    takenAt: NOW.toISOString(),
    ...over,
  };
}

const events: GameEvent[] = [
  { id: "c1", projectId: "demo-shop", kind: "commit", at: day(12), title: "Add cart", data: {} },
  { id: "c2", projectId: "demo-shop", kind: "commit", at: day(13), title: "Fix cart", data: {} },
  { id: "p1", projectId: "demo-shop", kind: "stage_point_ticked", at: day(14), title: "First point", data: {} },
  { id: "task:t1", projectId: null, kind: "task_done", at: day(14, 9), title: "Call plumber", data: { group: "life", minutes: 20, onTime: true } },
];

const tasks: Task[] = [
  { id: "t1", title: "Call plumber", group: "life", lane: "next", minutes: 20, due: "2026-12-14", status: "done", createdAt: day(10), closedAt: day(14, 9) },
  { id: "t2", title: "Buy paint", group: "life", projectId: "kitchen", lane: "now", status: "open", createdAt: day(10), closedAt: null },
  { id: "t3", title: "Later thing", group: "health", lane: "next", status: "open", createdAt: day(10), closedAt: null },
];

function input(): StateInput {
  return {
    projects: [
      { id: "demo-shop", name: "Demo Shop", kind: "code", path: "/x", group: "software", links: { repo: "r1", chat: "c1" }, addedAt: day(1) },
      { id: "kitchen", name: "Kitchen", kind: "plain", group: "life", links: {}, addedAt: day(1) },
      { id: "old-app", name: "Old App", kind: "code", path: "/y", group: "software", links: {}, addedAt: new Date(2026, 10, 1).toISOString() },
    ],
    groups: [
      { id: "software", name: "Software", addedAt: day(1) },
      { id: "health", name: "Health", addedAt: day(1) },
      { id: "life", name: "Life", addedAt: day(1) },
    ],
    events,
    tasks,
    snapshots: { "demo-shop": snapshot(), "old-app": null },
  };
}

describe("buildState", () => {
  const state = buildState(input(), NOW);

  it("passes its own schema", () => {
    expect(stateSchema.parse(state)).toEqual(state);
    expect(state.schemaVersion).toBe(1);
    expect(state.asOf).toBe("2026-12-14");
    expect(state.bosses).toEqual([]);
  });

  it("scores the player", () => {
    // commits 5 + 5, point 120 + 12, task 40 + 4 (the streak reaches 3 days on the 14th) = 186
    expect(state.player).toMatchObject({ xp: 186, level: 1, xpIntoLevel: 86, xpForNext: 200, streakDays: 3 });
  });

  it("builds groups, projects, stats, stage and effects", () => {
    expect(state.groups.map((g) => [g.id, g.projectCount, g.openTasks, g.xp])).toEqual([
      ["software", 2, 0, 5 + 5 + 120 + 12],
      ["health", 0, 1, 0],
      ["life", 1, 1, 44],
    ]);
    const shop = state.projects[0];
    expect(shop).toMatchObject({
      id: "demo-shop",
      kind: "code",
      stats: { build: 2, plan: 0, ship: 5, tend: 0 },
      currentStage: { id: "2", name: "Engine core", goal: "Build the core.", pointsMet: 1, pointsTotal: 3 },
      nextStep: { text: "Second point", reason: "stage point 2 of 3" },
      links: { chat: "c1", repo: "r1" },
      lastEvent: { title: "First point", at: day(14) },
      idleDays: 0,
      effects: [],
    });
    const old = state.projects[2];
    expect(old).toMatchObject({ idleDays: null, lastEvent: null, nextStep: null, currentStage: null });
    expect(old?.effects[0]).toMatchObject({ id: "rusty" });
    expect(state.player.effects[0]).toMatchObject({ id: "in_the_zone", label: "In the Zone" });
  });

  it("lists every current stage, and currentStage is the first", () => {
    const roadmap = `Project: Demo Shop
Current stage: T1: Track one, M1: Track two, 9: Gone

## Stage T1: Track one

Status: current
Goal: First track.
Done when:
- ✅ A (met 2026-12-13: proof)
- B

## Stage M1: Track two

Status: current
Goal: Second track.
Done when:
- C
`;
    const two = buildState({ ...input(), snapshots: { "demo-shop": snapshot({ roadmap: parseRoadmap(roadmap) }), "old-app": null } }, NOW);
    const shop = two.projects[0];
    expect(shop?.currentStages).toEqual([
      { id: "T1", name: "Track one", goal: "First track.", pointsMet: 1, pointsTotal: 2 },
      { id: "M1", name: "Track two", goal: "Second track.", pointsMet: 0, pointsTotal: 1 },
    ]);
    expect(shop?.currentStage).toEqual(shop?.currentStages[0]);
    expect(stateSchema.parse(two)).toEqual(two);
    expect(state.projects[2]?.currentStages).toEqual([]);
    expect(state.projects[1]?.currentStages).toEqual([]);
  });

  it("gives plain projects no stats and no records", () => {
    const kitchen = state.projects[1];
    expect(kitchen).toMatchObject({ kind: "plain", stats: null, currentStage: null, effects: [] });
    expect(kitchen?.nextStep).toEqual({ text: "Buy paint", reason: "your task" });
  });

  it("lists own tasks by lane with xp for done ones", () => {
    expect(state.tasks.now.map((t) => t.id)).toEqual(["t2"]);
    expect(state.tasks.next.map((t) => t.id)).toEqual(["t3"]);
    expect(state.tasks.doneToday).toEqual([
      { id: "t1", title: "Call plumber", group: "life", projectId: null, due: "2026-12-14", minutes: 20, xp: 44 },
    ]);
  });

  it("keeps the 20 newest scored events, newest first, without zero-xp events", () => {
    expect(state.log.map((l) => l.title)).toEqual(["First point", "Call plumber", "Fix cart", "Add cart"]);
    const many: GameEvent[] = Array.from({ length: 30 }, (_, i) => ({
      id: `m${i}`,
      projectId: "demo-shop",
      kind: "merge",
      at: new Date(2026, 10, 1 + (i % 28), 10, i).toISOString(),
      title: `merge ${i}`,
      data: {},
    }));
    expect(buildState({ ...input(), events: many }, NOW).log).toHaveLength(20);
  });

  it("is deterministic", () => {
    expect(JSON.stringify(buildState(input(), NOW))).toBe(JSON.stringify(buildState(input(), new Date(NOW.getTime() + 3600_000))));
  });
});

describe("nextStep order", () => {
  const pick = (snap: RecordsSnapshot | null, ownTasks: Task[] = []) =>
    buildState({ ...input(), tasks: ownTasks, snapshots: { "demo-shop": snap, "old-app": null } }, NOW).projects[0]?.nextStep;

  it("1: the first unmet point of the current stage", () => {
    expect(pick(snapshot())?.reason).toBe("stage point 2 of 3");
  });

  it("2: the first ready queue task when every point is met", () => {
    const done = snapshot({ roadmap: parseRoadmap(ROADMAP.replace(/- Second point|- Third point/g, "- ✅ x")) });
    expect(pick(done)).toEqual({ text: "Ready thing", reason: "top of the task queue" });
  });

  it("3: the first owner task", () => {
    const snap = snapshot({ roadmap: null, queue: parseQueue("## Queue\n\n### Q1. A\n- State: blocked\n") });
    expect(pick(snap)).toEqual({ text: "Approve it", reason: "waits on you" });
  });

  it("4: an own task in lane now, else null", () => {
    const snap = snapshot({ roadmap: null, queue: null, myTasks: null });
    const own: Task = { ...tasks[1]!, projectId: "demo-shop", group: "software" };
    expect(pick(snap, [own])).toEqual({ text: "Buy paint", reason: "your task" });
    expect(pick(snap, [{ ...own, lane: "next" }])).toBeNull();
    expect(pick(null)).toBeNull();
  });
});

describe("state schema file", () => {
  it("the committed schema/state.schema.json matches the generated one", () => {
    const committed = JSON.parse(readFileSync("schema/state.schema.json", "utf8"));
    expect(committed).toEqual(JSON.parse(stateJsonSchemaText()));
  });
});
