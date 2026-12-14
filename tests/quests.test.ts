import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.js";
import { pickQuests } from "../src/core/quests.js";
import { buildState } from "../src/core/state.js";
import type { Task } from "../src/core/tasks.js";
import { parseRoadmap } from "../src/readers/records/roadmap.js";
import type { RecordsSnapshot } from "../src/readers/records/snapshot.js";
import { act, useSandbox } from "./helpers.js";

useSandbox();

const NOW = new Date(2026, 11, 14, 12, 0, 0);
const day = (d: number, h = 12) => new Date(2026, 11, d, h, 0, 0).toISOString();

const roadmapOf = (project: string, point: string) =>
  parseRoadmap(`Project: ${project}\nCurrent stage: 1: Start\n\n## Stage 1: Start\n\nStatus: current\nGoal: Go.\nDone when:\n- ${point}\n`);
const snap = (project: string, point: string): RecordsSnapshot => ({
  goalPlans: null,
  roadmap: roadmapOf(project, point),
  queue: null,
  myTasks: null,
  takenAt: NOW.toISOString(),
});

const task = (id: string, over: Partial<Task>): Task => ({
  id,
  title: `Task ${id}`,
  group: "life",
  lane: "next",
  status: "open",
  createdAt: day(1),
  closedAt: null,
  ...over,
});

const events: GameEvent[] = [
  { id: "c1", projectId: "busy-app", kind: "commit", at: day(13), title: "Work", data: {} },
  { id: "c2", projectId: "busy-app", kind: "commit", at: day(14), title: "Work", data: {} },
];

function stateWith(tasks: Task[]) {
  return buildState(
    {
      projects: [
        { id: "busy-app", name: "Busy App", kind: "code", path: "/x", group: "software", links: { repo: "r" }, addedAt: day(1) },
        { id: "old-app", name: "Old App", kind: "code", path: "/y", group: "software", links: { chat: "c" }, addedAt: new Date(2026, 10, 1).toISOString() },
      ],
      groups: [
        { id: "software", name: "Software", addedAt: day(1) },
        { id: "life", name: "Life", addedAt: day(1) },
      ],
      events,
      tasks,
      snapshots: { "busy-app": snap("Busy App", "Ship cart"), "old-app": snap("Old App", "Fix login") },
    },
    NOW,
  );
}

const tasks = [
  task("t1", { title: "Overdue call", due: "2026-12-12", minutes: 20 }),
  task("t2", { title: "Due today long", due: "2026-12-14", minutes: 90 }),
  task("t3", { title: "Someday", minutes: 30 }),
];

describe("pickQuests", () => {
  it("ranks overdue and due-today tasks first, then the rusty project, then the rest", () => {
    const quests = pickQuests(stateWith(tasks), { minutes: 120, limit: 10 });
    expect(quests.map((q) => q.title)).toEqual(["Overdue call", "Due today long", "Fix login", "Someday", "Ship cart"]);
    expect(quests[0]).toMatchObject({ source: "task", why: "Overdue by 2 days", minutes: 20, projectId: null });
    expect(quests[1]?.why).toBe("Due today");
    expect(quests[2]).toMatchObject({ source: "next_step", projectName: "Old App", links: { chat: "c" } });
    expect(quests[2]?.why).toMatch(/^Idle for \d+ days$/);
    expect(quests[4]).toMatchObject({ projectId: "busy-app", links: { repo: "r" }, minutes: null });
  });

  it("leaves out tasks longer than the minutes, but keeps next steps", () => {
    const quests = pickQuests(stateWith(tasks), { minutes: 25, limit: 10 });
    expect(quests.map((q) => q.title)).toEqual(["Overdue call", "Fix login", "Ship cart"]);
  });

  it("keeps only one group when asked, and obeys the limit", () => {
    const state = stateWith(tasks);
    expect(pickQuests(state, { minutes: 120, group: "software", limit: 10 }).map((q) => q.title)).toEqual(["Fix login", "Ship cart"]);
    expect(pickQuests(state, { minutes: 120, group: "life", limit: 10 }).every((q) => q.group === "life")).toBe(true);
    expect(pickQuests(state, { minutes: 120, limit: 2 })).toHaveLength(2);
  });

  it("gives an empty list when there is nothing", () => {
    const empty = buildState({ projects: [], groups: [], events: [], tasks: [], snapshots: {} }, NOW);
    expect(pickQuests(empty, { minutes: 45, limit: 3 })).toEqual([]);
  });
});

describe("quest.next", () => {
  it("is read-only and tells an empty setup what to do", async () => {
    const r = await act("quest.next");
    expect(r.exitCode).toBe(0);
    const data = r.result.ok ? (r.result.data as { quests: unknown[]; hint: string }) : null;
    expect(data?.quests).toEqual([]);
    expect(data?.hint).toMatch(/Track a project/);
    expect(r.result.ok && r.result.changes).toEqual([]);
  });

  it("returns an own task and refuses an unknown group", async () => {
    await act("task.add", { title: "Pick tiles", minutes: 30 });
    const r = await act("quest.next", { minutes: 45 });
    const quests = (r.result.ok ? (r.result.data as { quests: Array<{ title: string }> }).quests : []);
    expect(quests.map((q) => q.title)).toEqual(["Pick tiles"]);
    expect((await act("quest.next", { group: "nope" })).exitCode).toBe(2);
  });
});
