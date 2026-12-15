import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stateSchema, type GameState } from "../src/core/state-schema.js";
import {
  agePercent,
  bountiesHash,
  bountyScreen,
  byReward,
  cardText,
  mainHash,
  mainPriorityOn,
  matchesMinutes,
  NO_QUERY,
  parseBountyQuery,
  slotLabel,
  tasksOnYou,
  todayLine,
  totalsLine,
  waitLine,
  type Bounty,
  type BountyQuery,
} from "../web/src/views/bounty-model.js";
import { marksOf, pulse } from "../web/src/world/marks.js";

const demo = (): GameState => stateSchema.parse(JSON.parse(readFileSync(new URL("../web/fixtures/demo-state.json", import.meta.url), "utf8")));

function bounty(over: Partial<Bounty> = {}): Bounty {
  return {
    projectId: "p", projectName: "P", number: 1, title: "T", kind: "decision", state: "open", status: "open", waiting: false, waitText: null,
    added: null, ageDays: 0, value: 3, minutes: 10, reason: "Because", unlocks: null, key: false, by: "judge", reward: 70, base: 70,
    steps: "", why: "", doneWhen: "", claimedAt: null, xp: null, ...over,
  };
}

describe("bounty addresses", () => {
  it("reads and writes every filter, and the two agree", () => {
    const queries: BountyQuery[] = [
      NO_QUERY,
      { priority: true, min: 15, project: null, open: null },
      { priority: false, min: 30, project: "demo shop/ü", open: "demo-shop:4" },
      { priority: true, min: 5, project: "x", open: "x:1" },
    ];
    for (const q of queries) expect(parseBountyQuery(bountiesHash(q))).toEqual(q);
    expect(bountiesHash({ priority: true, min: 15 })).toBe("#/bounties?priority=1&min=15");
    expect(bountiesHash({})).toBe("#/bounties");
  });

  it("ignores unknown or broken values", () => {
    expect(parseBountyQuery("#/bounties?min=7&priority=yes")).toEqual(NO_QUERY);
    expect(parseBountyQuery("#/bounties")).toEqual(NO_QUERY);
  });

  it("keeps Main's priority filter in its own address", () => {
    expect(mainPriorityOn(mainHash(true))).toBe(true);
    expect(mainPriorityOn(mainHash(false))).toBe(false);
    expect(mainPriorityOn("")).toBe(false);
    expect(mainPriorityOn("#/bounties?priority=1")).toBe(false);
  });

  it("matches the minutes filters: at most 5, at most 15, 30 and more", () => {
    expect([5, 6, 15, 16, 29, 30, 45].filter((m) => matchesMinutes(m, 5))).toEqual([5]);
    expect([5, 6, 15, 16, 29, 30, 45].filter((m) => matchesMinutes(m, 15))).toEqual([5, 6, 15]);
    expect([5, 6, 15, 16, 29, 30, 45].filter((m) => matchesMinutes(m, 30))).toEqual([30, 45]);
  });
});

describe("the bounties screen model", () => {
  it("sorts by reward, highest first", () => {
    const list = [bounty({ number: 1, reward: 20 }), bounty({ number: 2, reward: 200 }), bounty({ number: 3, reward: 88 })].sort(byReward);
    expect(list.map((b) => b.number)).toEqual([2, 3, 1]);
  });

  it("filters the demo by priority, minutes and project", () => {
    const state = demo();
    const all = bountyScreen(state, NO_QUERY);
    expect(all.empty).toBe(false);
    expect(all.open.map((b) => b.reward)).toEqual([...all.open.map((b) => b.reward)].sort((a, b) => b - a));
    const prio = bountyScreen(state, { ...NO_QUERY, priority: true });
    expect(prio.open.length).toBeLessThan(all.open.length);
    expect(prio.open.every((b) => all.priority.has(b.projectId))).toBe(true);
    const quick = bountyScreen(state, { ...NO_QUERY, min: 5 });
    expect(quick.open.every((b) => b.minutes <= 5)).toBe(true);
    expect(quick.open.length).toBeGreaterThan(0);
    const one = bountyScreen(state, { ...NO_QUERY, project: "night-bot" });
    expect(new Set([...one.open, ...one.waiting, ...one.claimed].map((b) => b.projectId))).toEqual(new Set(["night-bot"]));
  });

  it("shows empty states for a state from before the bounties", () => {
    const state = demo();
    delete state.bounties;
    delete state.priorityProjects;
    for (const p of state.projects) {
      delete p.priority;
      delete p.deskClear;
      delete p.ownerTasksOpen;
    }
    expect(stateSchema.safeParse(state).success).toBe(true);
    const screen = bountyScreen(state, NO_QUERY);
    expect(screen).toMatchObject({ empty: true, today: null, open: [], waiting: [], claimed: [], cleanDesk: [] });
    expect(screen.priority.size).toBe(0);
    expect(totalsLine(screen.totals)).toBe("0 open · 0 waiting · 0 XP on the board");
  });
});

describe("bounty card texts", () => {
  it("shows the age bonus only when the reward proves it", () => {
    // value 4: base 110; 12 days: +45%; priority: +25% -> 187
    const old = bounty({ value: 4, base: 110, reward: 187, ageDays: 12, kind: "test", minutes: 15 });
    expect(agePercent(old, true)).toBe(45);
    expect(cardText(old, true).meta).toBe("Value 4 of 5 · test · 15 min · open 12 days, +45% · +25% priority");
    expect(cardText(bounty({ value: 1, base: 20, reward: 22, ageDays: 5 }), false).meta).toBe("Value 1 of 5 · decision · 10 min · open 5 days, +10%");
    // A reward that no age percent explains: the age shows without a number.
    expect(cardText(bounty({ base: 70, reward: 99, ageDays: 9 }), false).meta).toBe("Value 3 of 5 · decision · 10 min · open 9 days");
    expect(cardText(bounty({ base: 70, reward: 88, ageDays: 1 }), true).meta).toBe("Value 3 of 5 · decision · 10 min · +25% priority");
  });

  it("writes the reason, the rule guess and the key line", () => {
    expect(cardText(bounty(), false)).toMatchObject({ reason: "Reason: Because", ruleGuess: false, keyLine: null });
    expect(cardText(bounty({ by: "rule", reason: "rule: start 3" }), false)).toMatchObject({ reason: null, ruleGuess: true });
    expect(cardText(bounty({ key: true }), false).keyLine).toBe("Key task");
    expect(cardText(bounty({ key: true, unlocks: "stage 2" }), false).keyLine).toBe("Key task · unlocks stage 2");
    expect(waitLine(bounty({ waiting: true, waitText: "until Friday" }))).toBe("Waits: until Friday");
  });

  it("writes the today line, the slot labels and the owner task count", () => {
    const today = demo().bounties?.today;
    if (!today) throw new Error("the demo has no today block");
    expect(todayLine(today)).toBe("1 of 3 done · all three: +30 XP · 1 swap left");
    expect(todayLine({ ...today, picks: today.picks.slice(0, 2), swapsLeft: 0 })).toBe("1 of 2 done · 0 swaps left");
    expect(today.picks.map(slotLabel)).toEqual(["Quick · 5 min", "High value · 10 min", "Old · open 12 days"]);
    expect([tasksOnYou(1), tasksOnYou(3)]).toEqual(["1 task on you", "3 tasks on you"]);
  });
});

describe("world marks", () => {
  it("gives a beacon to a priority project and a flag to a clean desk", () => {
    expect(marksOf({ priority: true, deskClear: false })).toEqual(["beacon"]);
    expect(marksOf({ priority: false, deskClear: true })).toEqual(["flag"]);
    expect(marksOf({ priority: true, deskClear: true })).toEqual(["beacon", "flag"]);
    expect(marksOf({ priority: false, deskClear: false })).toEqual([]);
  });

  it("pulses between 0 and 1 and stands still with reduced motion", () => {
    for (const t of [0, 0.3, 1.1, 2.4, 9]) {
      expect(pulse(t, false)).toBeGreaterThanOrEqual(0);
      expect(pulse(t, false)).toBeLessThanOrEqual(1);
      expect(pulse(t, true)).toBe(pulse(0, true));
    }
  });
});
