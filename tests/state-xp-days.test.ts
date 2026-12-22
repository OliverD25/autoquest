import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.js";
import { buildState, XP_DAYS, type StateInput } from "../src/core/state.js";
import { stateSchema } from "../src/core/state-schema.js";

const NOW = new Date(2026, 11, 14, 12, 0, 0);
const at = (day: number, h = 12, m = 0) => new Date(2026, 11, day, h, m, 0).toISOString();
// A merge is worth 40 XP and the days have gaps, so no streak bonus applies.
const merge = (id: string, when: string): GameEvent => ({ id, projectId: "demo-shop", kind: "merge", at: when, title: id, data: {} });

function input(events: GameEvent[]): StateInput {
  return {
    projects: [{ id: "demo-shop", name: "Demo Shop", kind: "code", path: "/x", group: "software", links: {}, addedAt: at(1) }],
    groups: [{ id: "software", name: "Software", addedAt: at(1) }],
    events,
    tasks: [],
    snapshots: {},
  };
}

describe("XP over time", () => {
  it("lists 14 local days, oldest first, with 0 for a day without events", () => {
    const state = buildState(input([]), NOW);
    expect(XP_DAYS).toBe(14);
    expect(state.xpByDay).toHaveLength(14);
    expect(state.xpByDay![0]).toEqual({ date: "2026-12-01", xp: 0 });
    expect(state.xpByDay![13]).toEqual({ date: "2026-12-14", xp: 0 });
    expect(stateSchema.parse(state)).toEqual(state);
  });

  it("puts an event on its local day, also just before and after midnight", () => {
    const state = buildState(input([merge("late", at(10, 23, 59)), merge("early", at(12, 0, 1))]), NOW);
    const xp = new Map(state.xpByDay!.map((d) => [d.date, d.xp]));
    expect([xp.get("2026-12-10"), xp.get("2026-12-11"), xp.get("2026-12-12")]).toEqual([40, 0, 40]);
  });

  it("splits this week (today and 6 days before) from the 7 days before it", () => {
    const state = buildState(input([merge("today", at(14, 9)), merge("first-of-week", at(8)), merge("last-of-earlier", at(7)), merge("first-of-earlier", at(1)), merge("too-old", new Date(2026, 10, 30, 12).toISOString())]), NOW);
    expect(state.projects[0]).toMatchObject({ xp7d: 80, xpPrev7d: 80 });
    expect(state.player).toMatchObject({ xpToday: 40, xp7d: 80 });
  });

  it("counts the judge's bonus of a day for the player but not for a project", () => {
    const state = buildState({ ...input([]), judgements: { version: 1, days: { "2026-12-14": { recap: "Good day", bonus: { xp: 25, reason: "focus" }, questNames: [], noteRewards: [], farming: [], judgedAt: at(14) } as never } } }, NOW);
    expect(state.player).toMatchObject({ xpToday: 25, xp7d: 25 });
    expect(state.xpByDay![13]!.xp).toBe(25);
    expect(state.projects[0]!.xp7d).toBe(0);
  });
});
