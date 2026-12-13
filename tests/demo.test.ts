import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runDemo } from "../scripts/demo-run.js";
import { stateSchema } from "../src/core/state-schema.js";

describe("pnpm demo", () => {
  it("syncs twice into a temp folder and gives a valid state with a boss", async () => {
    const { home, state, syncs } = await runDemo(new Date(2026, 11, 14, 12, 0, 0));
    expect(stateSchema.parse(state)).toEqual(state);
    expect(state.bosses).toHaveLength(1);
    expect(state.bosses[0]).toMatchObject({ projectId: "demo-shop", planId: "G1", pointsMet: 1, pointsTotal: 3 });
    expect(state.projects.map((p) => p.id)).toEqual(["renovate-the-kitchen", "learn-to-swim", "demo-shop"]);
    expect(state.projects[2]?.nextStep).toEqual({ text: "A test payment succeeds", reason: "goal plan G1" });
    expect(state.player.xp).toBe(75);
    expect(syncs[1]).toMatchObject({ newEvents: 0, stateChanged: false });
    expect(existsSync(join(home, "state.json"))).toBe(true);
    expect(home.includes("autoquest-demo-")).toBe(true);
  });
});
