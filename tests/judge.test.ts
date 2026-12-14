import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appendEvents } from "../src/core/event-log.js";
import type { EventKind, GameEvent } from "../src/core/events.js";
import type { GameState } from "../src/core/state-schema.js";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();
const NOW = new Date(2026, 11, 20, 12, 0, 0);
const DAY = "2026-12-18";

const ev = (id: string, kind: EventKind, over: Partial<GameEvent> = {}): GameEvent => ({
  id,
  projectId: "demo-app",
  kind,
  at: new Date(2026, 11, 18, 10, 0, 0).toISOString(),
  title: `${kind} ${id}`,
  data: {},
  ...over,
});

// Rule XP of the day: 2 merges (80) + 4 commits (20) = 100, so the bonus limit is 25.
async function seed() {
  mkdirSync(box.home, { recursive: true });
  writeFileSync(join(box.home, "rules.json"), JSON.stringify({ fairRulesFrom: "2000-01-01" }));
  await act("project.track", { name: "Demo App", path: box.work, kind: "plain" }, false, NOW);
  await appendEvents([
    ev("m1", "merge"),
    ev("m2", "merge"),
    ev("c1", "commit", { data: { changedLines: 40 } }),
    ev("c2", "commit"),
    ev("c3", "commit"),
    ev("c4", "commit"),
    ev("task:t1", "task_done", { projectId: null, data: { group: "life", minutes: 30 } }),
  ]);
}

const answer = (over: Record<string, unknown> = {}) => ({
  day: DAY,
  recap: "A steady day on the demo app.",
  questNames: [{ eventId: "m1", name: "The Great Merge" }],
  bonus: { xp: 10, reason: "Good focus" },
  farming: [],
  ...over,
});
const apply = (input: Record<string, unknown>, now = NOW) => act("judge.apply", input, false, now);
const errorOf = (r: Awaited<ReturnType<typeof apply>>) => (r.result.ok ? null : r.result.error.code);

describe("judge.prepare", () => {
  it("builds the packet for a day, yesterday by default", async () => {
    await seed();
    const r = await act("judge.prepare", { day: DAY }, false, NOW);
    const packet = r.result.ok ? (r.result.data as Record<string, unknown> & { events: Array<Record<string, unknown>> }) : null;
    expect(packet).toMatchObject({ day: DAY, ruleXp: 100, maxBonus: 25, alreadyJudged: false });
    expect(packet?.events).toHaveLength(7);
    expect(packet?.events.find((e) => e.id === "c1")).toMatchObject({ kind: "commit", project: "Demo App", baseXp: 5, changedLines: 40 });
    expect(packet?.events.find((e) => e.id === "task:t1")).toMatchObject({ group: "life", project: null });
    expect(packet?.answerFormat).toContain("recap");
    const yesterday = await act("judge.prepare", {}, false, new Date(2026, 11, 19, 12));
    expect(yesterday.result.ok && (yesterday.result.data as { day: string }).day).toBe(DAY);
  });

  it("refuses today and the future, and writes nothing", async () => {
    await seed();
    expect((await act("judge.prepare", { day: "2026-12-20" }, false, NOW)).exitCode).toBe(2);
    expect((await act("judge.prepare", { day: "2027-01-01" }, false, NOW)).exitCode).toBe(2);
    expect(homeHas(box, "judgements.json")).toBe(false);
  });
});

describe("judge.apply refusals", () => {
  it("refuses an event that is not of that day", async () => {
    await seed();
    expect(errorOf(await apply(answer({ questNames: [{ eventId: "nope", name: "X" }] })))).toBe("unknown_event");
    expect(errorOf(await apply(answer({ farming: [{ eventId: "nope", reason: "x" }] })))).toBe("unknown_event");
    expect(homeHas(box, "judgements.json")).toBe(false);
  });

  it("refuses farming on an event that is not a commit", async () => {
    await seed();
    expect(errorOf(await apply(answer({ farming: [{ eventId: "m1", reason: "x" }] })))).toBe("farming_not_commit");
    expect(homeHas(box, "judgements.json")).toBe(false);
  });

  it("refuses today and the future", async () => {
    await seed();
    expect(errorOf(await apply(answer({ day: "2026-12-20", questNames: [] })))).toBe("day_not_over");
    expect(errorOf(await apply(answer({ day: "2026-12-25", questNames: [] })))).toBe("day_not_over");
    expect(homeHas(box, "judgements.json")).toBe(false);
  });

  it("accepts a bonus of exactly 25% and refuses one more", async () => {
    await seed();
    expect(errorOf(await apply(answer({ bonus: { xp: 26, reason: "too much" } })))).toBe("bonus_too_high");
    expect(homeHas(box, "judgements.json")).toBe(false);
    expect((await apply(answer({ bonus: { xp: 25, reason: "the limit" } }))).exitCode).toBe(0);
  });

  it("counts the limit after farming events are set to 0", async () => {
    await seed();
    const farming = [{ eventId: "c1", reason: "padding" }, { eventId: "c2", reason: "padding" }];
    expect(errorOf(await apply(answer({ farming, bonus: { xp: 23, reason: "x" } })))).toBe("bonus_too_high");
    expect((await apply(answer({ farming, bonus: { xp: 22, reason: "x" } }))).exitCode).toBe(0);
  });

  it("refuses a bad shape: a long recap, a long name, a negative bonus", async () => {
    await seed();
    expect((await apply(answer({ recap: "x".repeat(601) }))).exitCode).toBe(1);
    expect((await apply(answer({ questNames: [{ eventId: "m1", name: "x".repeat(81) }] }))).exitCode).toBe(1);
    expect((await apply(answer({ bonus: { xp: -1, reason: "x" } }))).exitCode).toBe(1);
  });
});

describe("judge.apply storing", () => {
  it("applies the identical answer again with no changes, and refuses a different one unless replace", async () => {
    await seed();
    const first = await apply(answer());
    expect(first.result.ok && first.result.changes).toHaveLength(1);
    const file = readFileSync(join(box.home, "judgements.json"), "utf8");
    const again = await apply(answer({ questNames: [...answer().questNames].reverse() }), new Date(2026, 11, 21, 9));
    expect(again.exitCode).toBe(0);
    expect(again.result.ok && again.result.changes).toEqual([]);
    expect(readFileSync(join(box.home, "judgements.json"), "utf8")).toBe(file);

    const other = answer({ recap: "Another view." });
    expect(errorOf(await apply(other))).toBe("already_judged");
    expect((await apply({ ...other, replace: true })).exitCode).toBe(0);
    const stored = readHomeJson(box, "judgements.json") as { days: Record<string, { recap: string }> };
    expect(stored.days[DAY]?.recap).toBe("Another view.");
  });

  it("writes an audit line with the bonus and its reason", async () => {
    await seed();
    await apply(answer({ bonus: { xp: 12, reason: "Finished a hard fix" } }));
    const lines = readFileSync(join(box.home, "audit.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const line = lines.find((l) => l.action === "judge.apply");
    expect(line.changes).toMatchObject({ day: DAY, bonus: { xp: 12, reason: "Finished a hard fix" } });
  });

  it("takes structured fields as JSON text, as the command line passes them", async () => {
    await seed();
    const r = await apply({
      day: DAY,
      recap: "From the CLI",
      questNames: JSON.stringify([{ eventId: "m1", name: "Name" }]),
      bonus: JSON.stringify({ xp: 1, reason: "r" }),
      farming: "[]",
    });
    expect(r.exitCode).toBe(0);
  });

  it("lists the judged days", async () => {
    await seed();
    await apply(answer({ farming: [{ eventId: "c1", reason: "padding" }], bonus: { xp: 5, reason: "x" } }));
    const r = await act("judge.list", {}, false, NOW);
    expect(r.result.ok && (r.result.data as { days: unknown[] }).days).toMatchObject([
      { day: DAY, recap: "A steady day on the demo app.", bonus: { xp: 5 }, questNames: 1, farming: 1 },
    ]);
  });
});

describe("judge in scoring and state", () => {
  it("scores farming at 0, adds the bonus to the player only, names quests, and stays stable", async () => {
    await seed();
    await act("sync.run", {}, false, NOW);
    const before = readHomeJson(box, "state.json") as GameState;
    expect(before.player.xp).toBe(145);
    expect(before).not.toHaveProperty("judge");

    await apply(answer({ farming: [{ eventId: "c1", reason: "padding" }], bonus: { xp: 20, reason: "x" } }));
    await act("sync.run", {}, false, NOW);
    const state = readHomeJson(box, "state.json") as GameState;
    expect(state.player.xp).toBe(145 - 5 + 20);
    expect(state.projects[0]?.xp).toBe(95);
    expect(state.judge).toEqual({ lastDay: DAY, recap: "A steady day on the demo app.", bonus: 20 });
    expect(state.recaps).toEqual([{ day: DAY, recap: "A steady day on the demo app.", bonus: 20 }]);
    expect(state.log.find((l) => l.title === "merge m1")?.questName).toBe("The Great Merge");
    expect(state.log.some((l) => l.title === "commit c1")).toBe(false);

    const again = await act("sync.run", {}, false, NOW);
    expect(again.result.ok && (again.result.data as { stateChanged: boolean }).stateChanged).toBe(false);
    expect(existsSync(join(box.home, "state.json"))).toBe(true);
  });

  it("keeps only the last 7 judged days in the recaps", async () => {
    await seed();
    const days = Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [`2026-12-0${i + 1}`, { recap: `r${i}`, questNames: [], bonus: { xp: 0, reason: "" }, farming: [], appliedAt: NOW.toISOString() }]),
    );
    writeFileSync(join(box.home, "judgements.json"), JSON.stringify({ version: 1, days }));
    await act("sync.run", {}, false, NOW);
    const state = readHomeJson(box, "state.json") as GameState;
    expect(state.recaps).toHaveLength(7);
    expect(state.recaps?.[0]?.day).toBe("2026-12-09");
  });
});
