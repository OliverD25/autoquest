import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";
import { bountyProject, minutesLater, readBounties, readEvents, sync, writeTasks } from "./bounty-helpers.js";
import type { GameState } from "../src/core/state-schema.js";

const box = useSandbox();
const NOW = new Date(2026, 11, 14, 12, 0, 0);
const LATER = minutesLater(NOW, 120);

const ok = async (name: string, input: Record<string, unknown>, dryRun = false, now = NOW) => {
  const r = await act(name, input, dryRun, now);
  if (!r.result.ok) throw new Error(`${name}: ${r.result.error.message}`);
  return r.result;
};
const fileText = () => readFileSync(join(box.home, "bounties.json"), "utf8");

// 1: quick (5 min), 2: decision, high value (10 min), 3: old test (20 min), 4: waiting
const TASKS = [
  { number: 1, kind: "click", added: "2026-12-13" },
  { number: 2, kind: "decision", added: "2026-12-12", why: "The release waits for this." },
  { number: 3, kind: "test", added: "2026-12-01" },
  { number: 4, kind: "command", state: "Wait: task 2", added: "2026-11-20" },
];

describe("bounty list, show and rate", () => {
  it("lists by state and minutes, the best reward first, and shows the full steps", async () => {
    await bountyProject(box, "alpha", TASKS, [], NOW);
    await sync(NOW);
    const open = (await ok("bounty.list", {})).data as { bounties: Array<{ number: number; reward: number; waiting: boolean }> };
    expect(open.bounties.map((b) => [b.number, b.reward])).toEqual([
      [2, 160],
      [3, 105],
      [1, 70],
    ]);
    const waiting = (await ok("bounty.list", { state: "waiting" })).data as { bounties: Array<{ number: number; waitText: string }> };
    expect(waiting.bounties).toMatchObject([{ number: 4, waitText: "task 2" }]);
    const quick = (await ok("bounty.list", { state: "all", maxMinutes: 5 })).data as { bounties: Array<{ number: number }> };
    expect(quick.bounties.map((b) => b.number)).toEqual([4, 1]);
    const shown = (await ok("bounty.show", { project: "alpha", number: "2" })).data as { bounty: { steps: string; doneWhen: string; projectName: string }; links: object };
    expect(shown.bounty).toMatchObject({ steps: "1. Do step one of task 2.", doneWhen: "it is done.", projectName: "alpha" });
    expect((await act("bounty.show", { project: "alpha", number: 9 }, false, NOW)).exitCode).toBe(2);
  });

  it("rates a bounty, the owner overrules Claude, a dry run writes nothing", async () => {
    await bountyProject(box, "alpha", TASKS, [], NOW);
    await sync(NOW);
    const before = fileText();
    const dry = await ok("bounty.rate", { project: "alpha", number: 1, value: 5, reason: "made-up reason", by: "judge" }, true);
    expect(dry.changes).toHaveLength(1);
    expect(fileText()).toBe(before);
    await ok("bounty.rate", { project: "alpha", number: "1", value: "5", minutes: "15", reason: "made-up reason", unlocks: "the next stage", key: "true", by: "judge" });
    expect(readBounties(box).bounties[0]?.rating).toMatchObject({ value: 5, minutes: 15, unlocks: "the next stage", key: true, by: "judge" });
    await ok("bounty.rate", { project: "alpha", number: 1, value: 2, reason: "smaller than it looks" });
    const refused = await act("bounty.rate", { project: "alpha", number: 1, value: 4, reason: "again", by: "judge" }, false, NOW);
    expect(refused.exitCode).toBe(2);
    expect(refused.result.ok ? null : refused.result.error.code).toBe("owner_rated");
    expect((await act("bounty.rate", { project: "alpha", number: 1, value: 6 }, false, NOW)).exitCode).toBe(1);
    expect((await act("bounty.rate", { project: "nope", number: 1, value: 3 }, false, NOW)).exitCode).toBe(2);
    // A rated bounty keeps its rating when the file changes; a rule rating follows the file.
    await sync(LATER);
    expect(readBounties(box).bounties[0]?.rating).toMatchObject({ value: 2, by: "owner" });
  });
});

describe("today's three", () => {
  it("picks one quick, one high value and one old, fixed for the day, with one swap", async () => {
    const dir = await bountyProject(box, "alpha", [...TASKS, { number: 5, kind: "click", added: "2026-12-10" }], [], NOW);
    await sync(NOW);
    const today = (await ok("bounty.today", {})).data as { today: { picks: Array<{ slot: string; number: number; done: boolean }>; swapsLeft: number } };
    expect(today.today.picks.map((p) => [p.slot, p.number])).toEqual([
      ["quick", 5],
      ["value", 2],
      ["old", 3],
    ]);
    expect(today.today.swapsLeft).toBe(1);
    writeTasks(dir, [...TASKS, { number: 5, kind: "click", added: "2026-12-10" }, { number: 6, kind: "decision", added: "2026-11-01", why: "Deploy waits." }], []);
    await sync(minutesLater(NOW, 5));
    const state = readHomeJson(box, "state.json") as GameState;
    expect(state.bounties?.today.picks.map((p) => p.number)).toEqual([5, 2, 3]);

    const before = fileText();
    expect((await ok("bounty.today", { swap: "quick" }, true)).changes).toHaveLength(1);
    expect(fileText()).toBe(before);
    const swapped = (await ok("bounty.today", { swap: "quick" })).data as { today: { picks: Array<{ number: number }>; swapsLeft: number } };
    expect(swapped.today.picks.map((p) => p.number)).toEqual([1, 2, 3]);
    expect(swapped.today.swapsLeft).toBe(0);
    const again = await act("bounty.today", { swap: "old" }, false, NOW);
    expect(again.exitCode).toBe(2);
  });

  it("all three claimed in a day give daily_three once; a new day picks again", async () => {
    const dir = await bountyProject(box, "alpha", [...TASKS, { number: 5, kind: "click", added: "2026-12-10" }], [], NOW);
    await sync(NOW);
    writeTasks(dir, [TASKS[0]!, TASKS[3]!], [2, 3, 5]);
    await sync(LATER);
    const daily = readEvents(box).filter((e) => e.kind === "daily_three");
    expect(daily.map((e) => e.id)).toEqual(["daily3:2026-12-14"]);
    const state = readHomeJson(box, "state.json") as GameState;
    expect(state.bounties?.today).toMatchObject({ done: true });
    expect(state.bounties?.today.picks.every((p) => p.done)).toBe(true);
    expect(state.bounties?.claimedRecent.map((b) => b.number)).toEqual([2, 3, 5]);
    await sync(minutesLater(LATER, 10));
    expect(readEvents(box).filter((e) => e.kind === "daily_three")).toHaveLength(1);

    const tomorrow = new Date(2026, 11, 15, 9, 0, 0);
    const dry = await ok("bounty.today", {}, true, tomorrow);
    expect(dry.changes).toHaveLength(1);
    expect(readBounties(box).today?.date).toBe("2026-12-14");
    const next = (await ok("bounty.today", {}, false, tomorrow)).data as { today: { date: string; picks: Array<{ number: number }> } };
    expect(next.today).toMatchObject({ date: "2026-12-15", picks: [{ number: 1 }] });
  });
});

describe("judge and bounties", () => {
  it("the packet lists bounties rated only by the rule, and judge.apply stores ratings", async () => {
    await bountyProject(box, "alpha", TASKS, [], NOW);
    await sync(NOW);
    await ok("bounty.rate", { project: "alpha", number: 3, value: 1, reason: "the owner says it is small" });
    const tomorrow = new Date(2026, 11, 15, 9, 0, 0);
    const packet = (await ok("judge.prepare", { day: "2026-12-14" }, false, tomorrow)).data as { unratedBounties: Array<{ number: number; projectName: string; stage: string | null; why: string }> };
    expect(packet.unratedBounties.map((b) => b.number)).toEqual([1, 2, 4]);
    expect(packet.unratedBounties[1]).toMatchObject({ projectName: "alpha", stage: null, why: "The release waits for this." });

    const answer = { day: "2026-12-14", recap: "A made-up day.", questNames: [], bonus: { xp: 0, reason: "none" }, farming: [] };
    const ratings = [
      { project: "alpha", number: 1, value: 2, minutes: 5, reason: "a quick click" },
      { project: "alpha", number: 3, value: 5, minutes: 20, reason: "tries to overrule the owner" },
    ];
    const before = fileText();
    await ok("judge.apply", { ...answer, bountyRatings: JSON.stringify(ratings) }, true, tomorrow);
    expect(fileText()).toBe(before);
    const applied = await ok("judge.apply", { ...answer, bountyRatings: ratings }, false, tomorrow);
    expect(applied.data).toMatchObject({ bountyRatings: 1, bountyRatingsSkipped: [{ project: "alpha", number: 3 }] });
    const file = readBounties(box);
    expect(file.bounties.find((b) => b.number === 1)?.rating).toMatchObject({ value: 2, by: "judge", reason: "a quick click" });
    expect(file.bounties.find((b) => b.number === 3)?.rating).toMatchObject({ value: 1, by: "owner" });

    const invented = await act("judge.apply", { ...answer, replace: true, bountyRatings: [{ project: "alpha", number: 77, value: 3, minutes: 5, reason: "invented" }] }, false, tomorrow);
    expect(invented.exitCode).toBe(2);
  });
});

describe("project priority", () => {
  it("sets, lists, refuses a fourth, removes; a dry run writes nothing", async () => {
    for (const name of ["one", "two", "three", "four"]) await act("project.track", { name, group: "life" }, false, NOW);
    const tracked = () => readFileSync(join(box.home, "tracked.json"), "utf8");
    const before = tracked();
    expect((await ok("project.priority", { id: "one", on: "true" }, true)).changes).toHaveLength(1);
    expect(tracked()).toBe(before);
    for (const id of ["one", "two", "three"]) await ok("project.priority", { id, on: true });
    expect((await ok("project.priority", { id: "two", on: true })).changes).toEqual([]);
    const fourth = await act("project.priority", { id: "four", on: true }, false, NOW);
    expect(fourth.exitCode).toBe(2);
    expect(fourth.result.ok ? "" : fourth.result.error.message).toContain('"one" (one), "two" (two), "three" (three)');
    const list = (await ok("project.list", {})).data as { projects: Array<{ id: string; priority?: boolean; prioritySince?: string }> };
    expect(list.projects.filter((p) => p.priority).map((p) => p.id)).toEqual(["one", "two", "three"]);
    expect(list.projects[0]?.prioritySince).toBe(NOW.toISOString());
    await ok("project.priority", { id: "two", on: "false" });
    await ok("project.priority", { id: "four", on: true });
    expect((await act("project.priority", { id: "nope", on: true }, false, NOW)).exitCode).toBe(2);
    expect((await act("project.priority", { id: "one" }, false, NOW)).exitCode).toBe(1);

    await sync(NOW);
    const state = readHomeJson(box, "state.json") as GameState;
    expect(state.priorityProjects).toEqual(["one", "three", "four"]);
    expect(state.projects.filter((p) => p.group === "life").map((p) => [p.id, p.priority])).toEqual([
      ["one", true],
      ["three", true],
      ["four", true],
      ["two", false],
    ]);
    expect(homeHas(box, "bounties.json")).toBe(true);
  });
});
