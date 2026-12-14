import { describe, expect, it } from "vitest";
import {
  activeDays,
  groupOfEvent,
  idleDays,
  levelInfo,
  momentum,
  playerEffects,
  projectEffects,
  scoreEvents,
  streakDays,
  sumStats,
  taskXp,
} from "../src/core/scoring.js";
import type { EventKind, GameEvent } from "../src/core/events.js";
import { appendEvents, loadEvents } from "../src/core/event-log.js";
import { localDate } from "../src/core/time.js";
import { useSandbox } from "./helpers.js";

useSandbox();

let n = 0;
function ev(kind: EventKind, day: string, over: Partial<GameEvent> = {}): GameEvent {
  n++;
  return { id: `e${n}`, projectId: "demo-shop", kind, at: `${day}T12:00:00.000Z`, title: `${kind} ${n}`, data: {}, ...over };
}

describe("xp table", () => {
  it("gives the fixed xp per kind and 0 for unknown kinds", () => {
    const kinds: EventKind[] = ["commit", "merge", "stage_point_ticked", "stage_done", "queue_task_done", "owner_task_closed"];
    const scored = scoreEvents(kinds.map((k, i) => ev(k, `2026-01-0${i + 1}`)));
    expect(scored.map((s) => s.baseXp)).toEqual([5, 40, 120, 350, 60, 40]);
    expect(scoreEvents([ev("whatever" as EventKind, "2026-03-01")])[0]?.xp).toBe(0);
  });

  it("scores task_done by minutes, with a floor, a cap and an on-time bonus", () => {
    expect(taskXp({})).toBe(30);
    expect(taskXp({ minutes: 20 })).toBe(30);
    expect(taskXp({ minutes: 4 })).toBe(10);
    expect(taskXp({ minutes: 500 })).toBe(120);
    expect(taskXp({ minutes: 20, onTime: true })).toBe(40);
    expect(taskXp({ minutes: null, onTime: false })).toBe(30);
  });

  it("only the first 10 commits per project per day score", () => {
    const events = [
      ...Array.from({ length: 12 }, () => ev("commit", "2026-02-01")),
      ev("commit", "2026-02-01", { projectId: "other" }),
      ev("commit", "2026-02-02"),
    ];
    const scored = scoreEvents(events);
    const mine = scored.filter((s) => s.projectId === "demo-shop" && s.day === "2026-02-01");
    expect(mine.filter((s) => s.xp === 5)).toHaveLength(10);
    expect(mine.filter((s) => s.xp === 0)).toHaveLength(2);
    expect(scored.filter((s) => s.projectId === "other")[0]?.xp).toBe(5);
    expect(scored.filter((s) => s.day === "2026-02-02")[0]?.xp).toBe(5);
  });
});

describe("streak and In the Zone", () => {
  const events = [ev("commit", "2026-04-01"), ev("commit", "2026-04-02"), ev("merge", "2026-04-03", { projectId: null }), ev("commit", "2026-04-05")];

  it("counts the run of active days, ending yesterday when today is empty", () => {
    const days = activeDays(events);
    expect(streakDays(days, "2026-04-03")).toBe(3);
    expect(streakDays(days, "2026-04-04")).toBe(3);
    expect(streakDays(days, "2026-04-05")).toBe(1);
    expect(streakDays(days, "2026-04-07")).toBe(0);
    expect(streakDays(new Set(), "2026-04-07")).toBe(0);
  });

  it("gives +10% on days where the streak so far is 3 or more", () => {
    const scored = scoreEvents(events);
    expect(scored.map((s) => [s.baseXp, s.bonus, s.xp])).toEqual([
      [5, 0, 5],
      [5, 0, 5],
      [40, 4, 44],
      [5, 0, 5],
    ]);
  });

  it("rounds the bonus", () => {
    const scored = scoreEvents([ev("commit", "2026-05-01"), ev("commit", "2026-05-02"), ev("commit", "2026-05-03"), ev("commit", "2026-05-04")]);
    expect(scored.map((s) => s.bonus)).toEqual([0, 0, 1, 1]);
  });

  it("makes the in_the_zone player effect from a streak of 3", () => {
    expect(playerEffects(2)).toEqual([]);
    expect(playerEffects(3)[0]).toMatchObject({ id: "in_the_zone", label: "In the Zone" });
  });
});

describe("levels", () => {
  it("uses 50 * L * (L + 1) as the xp needed for level L", () => {
    expect(levelInfo(0)).toEqual({ level: 0, xpIntoLevel: 0, xpForNext: 100 });
    expect(levelInfo(99).level).toBe(0);
    expect(levelInfo(100)).toEqual({ level: 1, xpIntoLevel: 0, xpForNext: 200 });
    expect(levelInfo(299).level).toBe(1);
    expect(levelInfo(300).level).toBe(2);
    expect(levelInfo(650)).toEqual({ level: 3, xpIntoLevel: 50, xpForNext: 400 });
  });
});

describe("stats, momentum, idle days and rusty", () => {
  it("sums stat points per rule, and skips capped commits", () => {
    const scored = scoreEvents([
      ev("commit", "2026-06-01"),
      ev("merge", "2026-06-02"),
      ev("stage_point_ticked", "2026-06-03"),
      ev("stage_done", "2026-06-04"),
      ev("queue_task_done", "2026-06-05"),
      ev("owner_task_closed", "2026-06-06"),
      ev("task_done", "2026-06-07"),
      ev("task_done", "2026-06-08", { projectId: null }),
    ]);
    expect(sumStats(scored)).toEqual({ build: 4, plan: 0, ship: 22, tend: 5 });
    const capped = scoreEvents(Array.from({ length: 12 }, () => ev("commit", "2026-06-09")));
    expect(sumStats(capped).build).toBe(10);
  });

  it("computes momentum from the last 14 days, capped at 100", () => {
    const today = "2026-07-15";
    const scored = scoreEvents([ev("stage_point_ticked", "2026-07-15"), ev("stage_point_ticked", "2026-07-08")]);
    expect(momentum(scored, today)).toBe(Math.round((120 + (120 * 0.5)) / 6));
    expect(momentum(scoreEvents([ev("stage_point_ticked", "2026-07-01")]), today)).toBe(0);
    expect(momentum(scoreEvents(Array.from({ length: 5 }, () => ev("stage_done", "2026-07-15"))), today)).toBe(100);
    expect(momentum([], today)).toBe(0);
  });

  it("gives idle days, or null without events", () => {
    const scored = scoreEvents([ev("commit", "2026-08-01"), ev("commit", "2026-08-03")]);
    expect(idleDays(scored, "2026-08-10")).toBe(7);
    expect(idleDays([], "2026-08-10")).toBeNull();
  });

  it("makes a code project rusty after 7 idle days, or 7 days without any event", () => {
    const base = { kind: "code" as const, addedDay: "2026-01-01", today: "2026-08-10" };
    expect(projectEffects({ ...base, idle: 7 })[0]).toMatchObject({ id: "rusty", label: "Rusty" });
    expect(projectEffects({ ...base, idle: 6 })).toEqual([]);
    expect(projectEffects({ ...base, idle: null })).toHaveLength(1);
    expect(projectEffects({ ...base, idle: null, addedDay: "2026-08-04" })).toEqual([]);
    expect(projectEffects({ ...base, kind: "plain", idle: 30 })).toEqual([]);
  });
});

describe("groups of events", () => {
  it("uses the project's group, or data.group for a task with no project", () => {
    const map = new Map([["demo-shop", "software"]]);
    expect(groupOfEvent(ev("commit", "2026-01-01"), map)).toBe("software");
    expect(groupOfEvent(ev("task_done", "2026-01-01", { projectId: null, data: { group: "life" } }), map)).toBe("life");
    expect(groupOfEvent(ev("task_done", "2026-01-01", { projectId: null }), map)).toBeNull();
  });
});

describe("event log", () => {
  it("appends only new ids, returns them, and loads sorted by time then id", async () => {
    const a = ev("commit", "2026-09-02", { id: "b" });
    const b = ev("commit", "2026-09-01", { id: "z" });
    const c = ev("commit", "2026-09-01", { id: "a" });
    expect(await appendEvents([a, b, b])).toEqual([a, b]);
    expect(await appendEvents([a, c])).toEqual([c]);
    expect((await loadEvents()).map((e) => e.id)).toEqual(["a", "z", "b"]);
    expect(await appendEvents([a, b, c])).toEqual([]);
  });

  it("loads an empty list when there is no log", async () => {
    expect(await loadEvents()).toEqual([]);
  });

  it("local dates use the machine's calendar", () => {
    expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});

describe("fair xp rules", () => {
  const commitOf = (day: string, data: Record<string, unknown>, over: Partial<GameEvent> = {}) => ev("commit", day, { data, ...over });

  it("pays 1 XP for a commit under 3 changed lines, 5 from 3 lines, and 5 when the size is unknown", () => {
    const scored = scoreEvents([
      commitOf("2026-02-01", { changedLines: 2 }),
      commitOf("2026-02-02", { changedLines: 3 }),
      commitOf("2026-02-03", {}),
      commitOf("2026-02-04", { changedLines: 0 }),
    ]);
    expect(scored.map((s) => s.baseXp)).toEqual([1, 5, 5, 1]);
  });

  it("counts a project's rule XP in full up to 300 a day and at half above it", () => {
    expect(scoreEvents([ev("stage_done", "2026-02-01")])[0]?.baseXp).toBe(350);
    const pieces = (n: number) => Array.from({ length: n }, () => ev("owner_task_closed", "2026-02-10"));
    // 40 XP each: 7 events = 280 (full), the 8th crosses 300 (20 full + 10 half)
    expect(scoreEvents(pieces(7)).map((s) => s.baseXp).slice(-1)).toEqual([40]);
    expect(scoreEvents(pieces(8)).map((s) => s.baseXp).slice(-1)).toEqual([30]);
    expect(scoreEvents(pieces(9)).map((s) => s.baseXp).slice(-1)).toEqual([20]);
  });

  it("keeps exactly 300 in full and halves the 301st point (rounded down)", () => {
    const first = ev("goal_point_met", "2026-02-20");
    // 150 (goal point) + 150 (goal point) = 300 in full, then one 1-XP commit gives floor(1/2) = 0
    const scored = scoreEvents([
      first,
      { ...first, id: "second-point", at: "2026-02-20T12:01:00.000Z" },
      commitOf("2026-02-20", { changedLines: 1 }, { at: "2026-02-20T12:02:00.000Z" }),
      commitOf("2026-02-20", { changedLines: 9 }, { at: "2026-02-20T12:03:00.000Z" }),
    ]);
    expect(scored.map((s) => s.baseXp)).toEqual([150, 150, 0, 2]);
  });

  it("does not cap own tasks or group-only events, and caps each project and day on its own", () => {
    const task = (id: string, projectId: string | null) =>
      ev("task_done", "2026-02-21", { id, projectId, data: { minutes: 80 } });
    const tasks = scoreEvents([task("t1", "demo-shop"), task("t2", "demo-shop"), task("t3", "demo-shop"), task("t4", "demo-shop"), task("t5", null)]);
    expect(tasks.map((s) => s.baseXp)).toEqual([120, 120, 120, 120, 120]);
    const two = scoreEvents([
      ev("stage_done", "2026-02-22", { projectId: "a" }),
      ev("stage_done", "2026-02-22", { projectId: "b" }),
      ev("stage_done", "2026-02-23", { projectId: "a" }),
    ]);
    expect(two.map((s) => s.baseXp)).toEqual([350, 350, 350]);
  });

  it("is deterministic: the same events in any order give the same scores", () => {
    const events = [commitOf("2026-02-24", { changedLines: 1 }), ev("stage_done", "2026-02-24"), ev("merge", "2026-02-24")];
    const a = scoreEvents(events).map((s) => [s.id, s.xp]);
    const b = scoreEvents([...events].reverse()).map((s) => [s.id, s.xp]);
    expect(b).toEqual(a);
  });

  it("gives the stat Plan to plan-only commits and Build to other commits", () => {
    const scored = scoreEvents([
      commitOf("2026-03-01", { planOnly: true, changedLines: 20 }),
      commitOf("2026-03-02", { planOnly: false, changedLines: 20 }),
      commitOf("2026-03-03", {}),
    ]);
    expect(sumStats(scored)).toEqual({ build: 2, plan: 1, ship: 0, tend: 0 });
  });
});
