import { describe, expect, it } from "vitest";
import { ageBonus, bountyReward, comboBonus, isoWeek, ruleRating } from "../src/core/bounty-rules.js";
import { pickToday, type BountyView } from "../src/core/bounty-view.js";

const AT = "2026-12-14T11:00:00.000Z";
const rule = (task: { title?: string; why?: string; kind: string; state?: string }) =>
  ruleRating({ title: task.title ?? "Made-up task", why: task.why, kind: task.kind, state: task.state ?? "Ready" }, AT);

describe("first value by rule", () => {
  it("starts at 3 and gives minutes by kind", () => {
    expect(rule({ kind: "click" })).toEqual({ value: 3, minutes: 5, reason: "rule: start 3", key: false, by: "rule", at: AT });
    expect(rule({ kind: "test" }).minutes).toBe(20);
    expect(rule({ kind: "decision" }).minutes).toBe(10);
    expect(rule({ kind: "something else" }).minutes).toBe(15);
  });

  it("adds 1 when other work waits, 1 for a decision or approval, and takes 1 for a test that looks done", () => {
    expect(rule({ kind: "click", why: "The release waits for this step." }).value).toBe(4);
    expect(rule({ kind: "command", title: "Deploy the site" }).value).toBe(4);
    expect(rule({ kind: "approval", why: "Stage 3 waits for this." }).value).toBe(5);
    expect(rule({ kind: "Decision" }).value).toBe(4);
    expect(rule({ kind: "test", state: "looks done" }).value).toBe(2);
    expect(rule({ kind: "test", state: "looks done", why: "it blocks nothing" }).value).toBe(3);
  });

  it("is the same for the same task", () => {
    const task = { kind: "decision", why: "This blocks the next stage." };
    expect(rule(task)).toEqual(rule(task));
    expect(rule(task).reason).toBe("rule: start 3, +1 other work waits for it, +1 decision");
  });
});

describe("bounty reward", () => {
  it("pays the base by value", () => {
    expect([1, 2, 3, 4, 5].map((value) => bountyReward({ value, ageDays: 0, comboStep: 0, priority: false }).reward)).toEqual([20, 40, 70, 110, 160]);
  });

  it("age bonus starts on day 4 with 5% a day, up to 50%", () => {
    expect([0, 3, 4, 5, 10, 13, 30].map(ageBonus)).toEqual([0, 0, 0.05, 0.1, 0.35, 0.5, 0.5]);
  });

  it("combo adds 10% a step, up to 50%", () => {
    expect([0, 1, 2, 5, 9].map(comboBonus)).toEqual([0, 0.1, 0.2, 0.5, 0.5]);
  });

  it("priority adds 25%, and all bonuses together stop at +100%", () => {
    expect(bountyReward({ value: 3, ageDays: 0, comboStep: 0, priority: true })).toMatchObject({ priority: 0.25, bonus: 0.25, reward: 88 });
    expect(bountyReward({ value: 5, ageDays: 30, comboStep: 9, priority: true })).toEqual({ value: 5, base: 160, ageBonus: 0.5, combo: 0.5, priority: 0.25, bonus: 1, reward: 320 });
  });

  it("ISO weeks", () => {
    expect(isoWeek("2026-12-14")).toBe("2026-W51");
    expect(isoWeek("2026-12-20")).toBe("2026-W51");
    expect(isoWeek("2026-12-21")).toBe("2026-W52");
    expect(isoWeek("2027-01-01")).toBe("2026-W53");
    expect(isoWeek("2027-01-04")).toBe("2027-W01");
  });
});

describe("today's three", () => {
  const view = (number: number, minutes: number, reward: number, ageDays: number, extra: Partial<BountyView> = {}): BountyView => ({
    projectId: "made-up",
    projectName: "Made-up",
    number,
    title: `Task ${number}`,
    kind: "click",
    state: "Ready",
    status: "open",
    waiting: false,
    waitText: null,
    added: null,
    ageDays,
    value: 3,
    minutes,
    reason: "",
    unlocks: null,
    key: false,
    by: "rule",
    reward,
    base: reward,
    steps: "",
    why: "",
    doneWhen: "",
    claimedAt: null,
    xp: null,
    ...extra,
  });

  it("picks one quick, one high value and one old, each different", () => {
    const views = [view(1, 5, 40, 1), view(2, 5, 70, 2), view(3, 30, 160, 0), view(4, 10, 20, 20), view(5, 1, 20, 0, { waiting: true })];
    expect(pickToday(views)).toEqual([
      { slot: "quick", project: "made-up", number: 2 },
      { slot: "value", project: "made-up", number: 3 },
      { slot: "old", project: "made-up", number: 4 },
    ]);
  });

  it("gives fewer picks when fewer bounties are open", () => {
    expect(pickToday([view(1, 5, 40, 1)])).toEqual([{ slot: "quick", project: "made-up", number: 1 }]);
    expect(pickToday([view(1, 5, 40, 1, { status: "claimed" })])).toEqual([]);
  });
});
