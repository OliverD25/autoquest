import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runDemo } from "../scripts/demo-run.js";
import { tierForLevel } from "../src/core/looks.js";
import { stateSchema } from "../src/core/state-schema.js";

describe("pnpm demo", () => {
  it("syncs twice into a temp folder and gives a valid state with a boss", async () => {
    const { home, state, syncs, readers } = await runDemo(new Date(2026, 11, 14, 12, 0, 0));
    expect(stateSchema.parse(state)).toEqual(state);
    expect(state.bosses).toHaveLength(1);
    expect(state.bosses[0]).toMatchObject({ projectId: "demo-shop", planId: "G1", pointsMet: 1, pointsTotal: 3 });
    expect(state.projects.map((p) => p.id)).toEqual(["renovate-the-kitchen", "learn-to-swim", "demo-shop", "demo-blog"]);
    expect(state.projects.find((p) => p.id === "demo-shop")?.nextStep).toEqual({ text: "A test payment succeeds", reason: "goal plan G1" });
    expect(state.player.xp).toBe(258);
    expect(state.groups.map((g) => [g.id, g.grows, g.level])).toEqual([["software", "tower", 0], ["health", "tree", 1], ["life", "ship", 0]]);
    expect(state.tasks.now.map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(state.tasks.next.map((t) => t.id)).toEqual(["t5"]);
    expect(state.character?.lines.find((l) => l.id === "health")).toMatchObject({ source: "group", level: 1 });
    expect(tierForLevel(1)).toBe(1);
    expect(readers.map((r) => r.id)).toEqual(["git", "records", "github-prs", "notion"]);
    expect(state.tools).toEqual([
      {
        id: "pocket-kit",
        name: "Pocket kit",
        home: "demo-shop",
        level: 1,
        uses: [
          { project: "demo-blog", tracked: true, proven: true, lost: false, provenAt: expect.any(String) },
          { name: "Side quest", tracked: false, proven: false, lost: false },
        ],
      },
      {
        id: "chart-widget",
        name: "Chart widget",
        home: "demo-blog",
        level: 0,
        uses: [{ project: "demo-shop", tracked: true, proven: false, lost: false }],
      },
    ]);
    expect(syncs[1]).toMatchObject({ newEvents: 0, stateChanged: false });
    expect(existsSync(join(home, "state.json"))).toBe(true);
    expect(home.includes("autoquest-demo-")).toBe(true);
  });
});
