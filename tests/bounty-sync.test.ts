import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { act, commit, readHomeJson, useSandbox } from "./helpers.js";
import { bountyProject, minutesLater, readBounties, readEvents, sync, writeTasks } from "./bounty-helpers.js";
import type { GameState } from "../src/core/state-schema.js";

const box = useSandbox();
const NOW = new Date(2026, 11, 14, 12, 0, 0);
const LATER = minutesLater(NOW, 120);
const owner = (n: number) => readEvents(box).find((e) => e.id === `owner:alpha:${n}`);

describe("bounties in a sync", () => {
  it("the first sync makes bounties.json with rule values and pays nothing; a dry run writes nothing", async () => {
    await bountyProject(box, "alpha", [{ number: 1, kind: "decision", added: "2026-12-01" }, { number: 2 }], [], NOW);
    expect((await sync(NOW, true)).newEvents).toBe(0);
    expect(existsSync(join(box.home, "bounties.json"))).toBe(false);
    const first = await sync(NOW);
    expect(first.xpGained).toBe(0);
    const file = readBounties(box);
    expect(file.bounties.map((b) => [b.number, b.rating.value, b.rating.by, b.status, b.added])).toEqual([
      [1, 4, "rule", "open", "2026-12-01"],
      [2, 3, "rule", "open", null],
    ]);
    expect(file.bounties[0]?.steps).toBe("1. Do step one of task 1.");
    expect(readEvents(box).filter((e) => e.kind === "owner_task_closed")).toEqual([]);
    expect((await sync(LATER)).newEvents).toBe(0);
  });

  it("a task in the done file pays its bounty once, with the breakdown in the event", async () => {
    const dir = await bountyProject(box, "alpha", [{ number: 1, added: "2026-12-12" }, { number: 2 }], [], NOW);
    await sync(NOW);
    writeTasks(dir, [{ number: 2 }], [1]);
    expect(await sync(LATER)).toMatchObject({ newEvents: 1, xpGained: 70 });
    expect(owner(1)?.data).toEqual({ number: 1, value: 3, base: 70, ageBonus: 0, combo: 0, priority: 0, bonus: 0, reward: 70, by: "rule" });
    expect(await sync(minutesLater(LATER, 5))).toMatchObject({ newEvents: 0, xpGained: 0 });
    expect(readBounties(box).bounties[0]).toMatchObject({ number: 1, status: "claimed", claimedAt: LATER.toISOString(), xp: 70 });
  });

  it("a dropped task pays 0, and pays once when it shows up in the done file later", async () => {
    const dir = await bountyProject(box, "alpha", [{ number: 1 }, { number: 2 }], [], NOW);
    await sync(NOW);
    writeTasks(dir, [{ number: 2 }], []);
    expect(await sync(LATER)).toMatchObject({ newEvents: 0, xpGained: 0 });
    expect(readBounties(box).bounties[0]).toMatchObject({ number: 1, status: "dropped", closedAt: LATER.toISOString() });
    writeTasks(dir, [{ number: 2 }], [1]);
    expect(await sync(minutesLater(LATER, 240))).toMatchObject({ newEvents: 1, xpGained: 70 });
    expect(await sync(minutesLater(LATER, 300))).toMatchObject({ newEvents: 0 });
  });

  it("without a done file a task pays when it leaves the open list", async () => {
    const dir = await bountyProject(box, "alpha", [{ number: 1 }, { number: 2 }], null, NOW);
    await sync(NOW);
    writeTasks(dir, [{ number: 2 }], null);
    expect(await sync(LATER)).toMatchObject({ newEvents: 1, xpGained: 70 });
  });

  it("an older task pays the age bonus", async () => {
    const dir = await bountyProject(box, "alpha", [{ number: 1, added: "2026-12-07" }, { number: 2 }], [], NOW);
    await sync(NOW);
    writeTasks(dir, [{ number: 2 }], [1]);
    await sync(LATER);
    expect(owner(1)?.data).toMatchObject({ ageBonus: 0.2, bonus: 0.2, reward: 84 });
  });

  it("claims within 60 minutes form a combo, in task-number order inside one sync", async () => {
    const dir = await bountyProject(box, "alpha", [1, 2, 3, 4, 5].map((number) => ({ number })), [], NOW);
    await sync(NOW);
    writeTasks(dir, [{ number: 3 }, { number: 4 }, { number: 5 }], [2, 1]);
    await sync(LATER);
    writeTasks(dir, [{ number: 4 }, { number: 5 }], [1, 2, 3]);
    await sync(minutesLater(LATER, 30));
    writeTasks(dir, [{ number: 5 }], [1, 2, 3, 4]);
    await sync(minutesLater(LATER, 30 + 61));
    expect([1, 2, 3, 4].map((n) => [owner(n)?.data.combo, owner(n)?.data.reward])).toEqual([
      [0, 70],
      [0.1, 77],
      [0.2, 84],
      [0, 70],
    ]);
  });

  it("all bonuses of a bounty stop at +100% of its base", async () => {
    const dir = await bountyProject(box, "alpha", [1, 2, 3, 4, 5].map((number) => ({ number, added: "2026-11-01" })), [], NOW);
    await act("project.priority", { id: "alpha", on: true }, false, NOW);
    await sync(NOW);
    writeTasks(dir, [{ number: 5 }], [1, 2, 3, 4]);
    await sync(LATER);
    expect(owner(4)?.data).toMatchObject({ ageBonus: 0.5, combo: 0.3, priority: 0.25, bonus: 1, reward: 140 });
  });

  it("the priority mark adds 25% to new events while it is on, and logged events keep their XP", async () => {
    const dir = await bountyProject(box, "alpha", [{ number: 1 }], [], NOW);
    await sync(NOW);
    await act("project.priority", { id: "alpha", on: true }, false, NOW);
    commit(dir, "b.txt", "1\n2\n3\n", "Add b", "2026-12-14T10:00:00Z");
    expect(await sync(LATER)).toMatchObject({ newEvents: 1, xpGained: 6 });
    expect(readEvents(box).find((e) => e.kind === "commit")?.data.priorityBonus).toBe(true);
    await act("project.priority", { id: "alpha", on: false }, false, LATER);
    commit(dir, "c.txt", "1\n2\n3\n", "Add c", "2026-12-14T11:00:00Z");
    expect(await sync(minutesLater(LATER, 10))).toMatchObject({ newEvents: 1, xpGained: 5 });
    expect((readHomeJson(box, "state.json") as GameState).player.xp).toBe(11);
  });

  it("a clean desk gives desk_cleared once per project and week", async () => {
    const dir = await bountyProject(box, "alpha", [{ number: 1 }, { number: 2, state: "Wait: a date" }], [], NOW);
    await sync(NOW);
    writeTasks(dir, [{ number: 2, state: "Wait: a date" }], [1]);
    await sync(LATER);
    const desk = readEvents(box).filter((e) => e.kind === "desk_cleared");
    expect(desk.map((e) => e.id)).toEqual(["desk:alpha:2026-W51"]);
    expect((readHomeJson(box, "state.json") as GameState).projects[0]).toMatchObject({ ownerTasksOpen: 0, deskClear: true });
    writeTasks(dir, [{ number: 3 }], [1, 2]);
    await sync(minutesLater(LATER, 10));
    writeTasks(dir, [], [1, 2, 3]);
    await sync(minutesLater(LATER, 20));
    expect(readEvents(box).filter((e) => e.kind === "desk_cleared")).toHaveLength(1);
    writeTasks(dir, [{ number: 4 }], [1, 2, 3]);
    await sync(new Date(2026, 11, 21, 9, 0, 0));
    writeTasks(dir, [], [1, 2, 3, 4]);
    await sync(new Date(2026, 11, 21, 10, 0, 0));
    expect(readEvents(box).filter((e) => e.kind === "desk_cleared").map((e) => e.id)).toEqual(["desk:alpha:2026-W51", "desk:alpha:2026-W52"]);
  });

  it("an old data home (no bounties.json, old snapshot, a flat owner event) syncs with no error and pays nothing twice", async () => {
    const dir = await bountyProject(box, "alpha", [{ number: 3 }], [2], NOW);
    const old = (n: number) => ({ number: n, title: `Made-up task ${n}`, state: "Ready", kind: "click" });
    mkdirSync(join(box.home, "snapshots"), { recursive: true });
    writeFileSync(join(box.home, "snapshots", "alpha.json"), JSON.stringify({ roadmap: null, queue: null, myTasks: { open: [old(1), old(2), old(3)] }, takenAt: "2026-12-10T08:00:00.000Z" }));
    const flat = { id: "owner:alpha:1", projectId: "alpha", kind: "owner_task_closed", at: "2026-12-10T08:00:00.000Z", title: "Made-up task 1", data: { number: 1 } };
    writeFileSync(join(box.home, "events.jsonl"), `${JSON.stringify(flat)}\n`);
    writeFileSync(join(box.home, "sync.json"), JSON.stringify({ lastSyncAt: "2026-12-10T08:00:00.000Z" }));
    const r = await sync(NOW);
    expect(r.newEvents).toBe(1);
    // No added date in the old snapshot: the age counts from when it was first seen (4 days, +5%).
    expect(owner(2)?.data).toMatchObject({ ageBonus: 0.05, reward: 74 });
    expect(readEvents(box).filter((e) => e.id === "owner:alpha:1")).toHaveLength(1);
    expect((readHomeJson(box, "state.json") as GameState).player.xp).toBe(40 + 74);
    expect(readBounties(box).bounties.map((b) => [b.number, b.status])).toEqual([
      [1, "claimed"],
      [2, "claimed"],
      [3, "open"],
    ]);
    writeTasks(dir, [{ number: 3 }], [2]);
    expect(await sync(LATER)).toMatchObject({ newEvents: 0, xpGained: 0 });
  });
});
