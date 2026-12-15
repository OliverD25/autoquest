import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runDemo } from "../scripts/demo-run.js";
import { tierForLevel } from "../src/core/looks.js";
import { stateSchema } from "../src/core/state-schema.js";

describe("pnpm demo", () => {
  it("syncs three times into a temp folder and gives a valid state with a boss", async () => {
    const { home, state, syncs, readers } = await runDemo(new Date(2026, 11, 14, 12, 0, 0));
    expect(stateSchema.parse(state)).toEqual(state);
    expect(state.bosses).toHaveLength(1);
    expect(state.bosses[0]).toMatchObject({ projectId: "demo-shop", planId: "G1", pointsMet: 1, pointsTotal: 3 });
    expect(state.projects.map((p) => p.id)).toEqual(["renovate-the-kitchen", "learn-to-swim", "demo-shop", "demo-blog"]);
    expect(state.projects.find((p) => p.id === "demo-shop")?.nextStep).toEqual({ text: "A test payment succeeds", reason: "goal plan G1" });
    // 258 before the priority mark: the shared tool use of Demo Shop pays 50 + 25%.
    expect(state.player.xp).toBe(271);
    expect(state.priorityProjects).toEqual(["demo-shop"]);
    expect(state.projects.find((p) => p.id === "demo-shop")).toMatchObject({ priority: true, ownerTasksOpen: 2, deskClear: false });
    const b = state.bounties!;
    expect(b.totals).toMatchObject({ open: 4, waiting: 1 });
    expect(b.open.map((x) => [x.projectId, x.number, x.value, x.by, x.key])).toEqual([
      ["demo-shop", 1, 5, "judge", true],
      ["demo-blog", 4, 4, "rule", false],
      ["demo-shop", 3, 3, "rule", false],
      ["demo-blog", 5, 3, "rule", false],
    ]);
    expect(b.waiting.map((x) => [x.number, x.waitText])).toEqual([[2, "task 1"]]);
    expect(b.today.picks.map((p) => [p.slot, p.projectId, p.number])).toEqual([
      ["quick", "demo-blog", 4],
      ["value", "demo-shop", 1],
      ["old", "demo-shop", 3],
    ]);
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
    expect(syncs[2]).toMatchObject({ newEvents: 0, stateChanged: false });
    expect(existsSync(join(home, "state.json"))).toBe(true);
    expect(home.includes("autoquest-demo-")).toBe(true);
  });
});
