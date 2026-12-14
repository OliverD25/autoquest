import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stateSchema } from "../src/core/state-schema.js";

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
});
