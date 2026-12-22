import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stateSchema, type GameState } from "../src/core/state-schema.js";
import { themeLayout, themeLabel } from "../web/src/theme.js";
import { chartBars, overallMomentum, projectRows, tiles, trend } from "../web/src/views/table-model.js";

const demo = (): GameState => stateSchema.parse(JSON.parse(readFileSync(new URL("../web/fixtures/demo-state.json", import.meta.url), "utf8")));

describe("table layout model", () => {
  it("is chosen by the Dashboard theme only", () => {
    expect([themeLayout("dashboard"), themeLayout("cyberpunk"), themeLayout("minimal"), themeLayout("forest")]).toEqual(["table", "cards", "cards", "cards"]);
    expect(themeLabel("dashboard")).toBe("Dashboard");
  });

  it("writes the trend as a signed percent, and says new or a dash when the earlier week had nothing", () => {
    expect(trend(118, 100)).toEqual({ text: "+18%", direction: "up" });
    expect(trend(78, 100)).toEqual({ text: "-22%", direction: "down" });
    expect(trend(100, 100)).toEqual({ text: "0%", direction: "flat" });
    expect(trend(40, 0)).toEqual({ text: "new", direction: "none" });
    expect(trend(0, 0)).toEqual({ text: "–", direction: "none" });
    expect(trend(undefined, undefined)).toEqual({ text: "–", direction: "none" });
  });

  it("keeps the order of Main, marks priority and counts the tasks on the owner", () => {
    const state = demo();
    const rows = projectRows(state, null, false);
    expect(rows.map((r) => r.project.id)).toEqual(state.projects.map((p) => p.id));
    expect(rows.filter((r) => r.priority).map((r) => r.project.id)).toEqual(state.priorityProjects);
    expect(rows.find((r) => r.project.id === "demo-shop")).toMatchObject({ priority: true, onYou: 3, trend: { text: "+18%" } });
  });

  it("narrows the rows by group and by priority", () => {
    const state = demo();
    expect(projectRows(state, "health", false).every((r) => r.project.group === "health")).toBe(true);
    expect(projectRows(state, null, true).map((r) => r.project.id)).toEqual(state.priorityProjects);
  });

  it("fills the five tiles", () => {
    expect(tiles(demo()).map((t) => [t.label, t.value])).toEqual([
      ["XP today", "220"],
      ["XP 7 days", "860"],
      ["To next level", "260"],
      ["Momentum", "41%"],
      ["On you", String(demo().bounties!.totals.open)],
    ]);
    expect(overallMomentum([])).toBeNull();
  });

  it("scales the bars to the best day and ends with today", () => {
    const bars = chartBars(demo().xpByDay);
    expect(bars).toHaveLength(14);
    expect(bars.at(-1)).toMatchObject({ date: "2026-12-14", title: "2026-12-14: 220 XP" });
    expect(Math.max(...bars.map((b) => b.height))).toBe(100);
    expect(chartBars([{ date: "d", xp: 0 }])[0]!.height).toBe(0);
  });
});
