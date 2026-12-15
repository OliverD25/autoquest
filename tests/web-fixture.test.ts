import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stateSchema } from "../src/core/state-schema.js";
import { toolLinks } from "../web/src/tools/model.js";

describe("web demo fixture", () => {
  const raw = JSON.parse(readFileSync(new URL("../web/fixtures/demo-state.json", import.meta.url), "utf8")) as unknown;

  it("passes the state schema", () => {
    expect(stateSchema.safeParse(raw).success).toBe(true);
  });

  it("covers the shapes the screen must show", () => {
    const state = stateSchema.parse(raw);
    expect(state.groups).toHaveLength(3);
    expect(state.projects.map((p) => p.level).sort((a, b) => a - b)).toEqual([1, 3, 5, 9, 12, 17]);
    expect(state.projects.some((p) => p.effects.some((e) => e.id === "rusty"))).toBe(true);
    expect(state.projects.some((p) => p.kind === "plain")).toBe(true);
    expect(state.bosses).toHaveLength(2);
  });

  it("shows every growing thing, including a rusty one and one with a boss that are not towers", () => {
    const state = stateSchema.parse(raw);
    expect(new Set(state.projects.map((p) => p.grows))).toEqual(new Set(["tower", "tree", "rocket", "castle", "ship"]));
    const rustyNonTower = state.projects.some((p) => p.grows !== "tower" && p.effects.some((e) => e.id === "rusty"));
    const bossNonTower = state.bosses.some((b) => state.projects.find((p) => p.id === b.projectId)?.grows !== "tower");
    expect(rustyNonTower).toBe(true);
    expect(bossNonTower).toBe(true);
  });

  it("shows every part of the game: owner tasks in each lane, a character with stat and group lines, tools at levels 0 and 1", () => {
    const state = stateSchema.parse(raw);
    expect([state.tasks.now.length, state.tasks.next.length, state.tasks.doneToday.length].every((n) => n > 0)).toBe(true);
    expect(state.tasks.doneToday.some((t) => t.proof === "link")).toBe(true);
    expect(state.tasks.doneToday.some((t) => t.note === true)).toBe(true);
    expect(state.character?.lines.some((l) => l.source === "stat")).toBe(true);
    expect(state.character?.lines.some((l) => l.source === "group")).toBe(true);
    expect(new Set(state.tools?.map((t) => t.level))).toEqual(new Set([0, 1]));
    expect(state.tools?.some((t) => t.uses.some((u) => u.lost))).toBe(true);
    expect(state.projects.some((p) => p.currentStages.length > 1)).toBe(true);
  });

  it("has a proven tool use across two groups, so the World shows a trace bridge between two plates", () => {
    const state = stateSchema.parse(raw);
    const groupOf = new Map(state.projects.map((p) => [p.id, p.group]));
    expect(toolLinks(state).some((l) => !l.lost && groupOf.get(l.from) !== groupOf.get(l.to))).toBe(true);
  });
});
