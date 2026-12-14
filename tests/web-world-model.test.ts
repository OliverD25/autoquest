import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stateSchema } from "../src/core/state-schema.js";
import { crumbs, easeInOut, fitExtents, focusUp } from "../web/src/world/focus.js";
import { buildModel } from "../web/src/world/model.js";

const state = stateSchema.parse(JSON.parse(readFileSync(new URL("../web/fixtures/demo-state.json", import.meta.url), "utf8")));

describe("focus helpers", () => {
  it("goes one level up and names the breadcrumb parts", () => {
    const project = { level: "project", groupId: "g", projectId: "p" } as const;
    expect(focusUp(project)).toEqual({ level: "group", groupId: "g" });
    expect(focusUp({ level: "group", groupId: "g" })).toEqual({ level: "life" });
    expect(crumbs(project, "Software", "Demo Shop").map((c) => c.label)).toEqual(["Life map", "Software", "Demo Shop"]);
    expect(crumbs({ level: "life" }, "", "")).toHaveLength(1);
  });

  it("zooms in for small circles, fits wide and narrow windows, and eases between 0 and 1", () => {
    expect(fitExtents(5, 5, 1.5, 40)).toBeGreaterThan(fitExtents(20, 20, 1.5, 40));
    expect(fitExtents(10, 4, 0.5, 40)).toBeLessThan(fitExtents(10, 4, 2, 40));
    const zoom = fitExtents(30, 10, 2, 40);
    expect((40 / 2) * 2 / zoom).toBeCloseTo(30 * 1.08);
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
  });
});

describe("world model from the demo state", () => {
  const model = buildModel(state);

  it("has a district per group and a slot per project", () => {
    expect(model.layout.districts).toHaveLength(3);
    expect(model.layout.slots).toHaveLength(6);
  });

  it("sums stage points, reads the boss and the rusty effect", () => {
    const shop = model.projects.get("demo-shop");
    expect(shop?.base.pointsMet).toBe(4);
    expect(shop?.base.pointsTotal).toBe(9);
    expect(shop?.base.boss).toEqual({ pointsMet: 2, pointsTotal: 5, tasksDone: 4, tasksTotal: 9 });
    expect(model.projects.get("pixel-notes")?.rusty).toBe(true);
    expect(model.projects.get("night-bot")?.rusty).toBe(false);
  });

  it("dims only a group whose projects are all idle", () => {
    expect(model.dimGroups.has("software")).toBe(false);
    expect(model.dimGroups.has("health")).toBe(false);
    expect(model.dimGroups.has("life")).toBe(true);
  });
});
