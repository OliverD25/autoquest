import { describe, expect, it } from "vitest";
import { computeLayout, spiralCells, type District, type LayoutGroup, type LayoutProject } from "../web/src/world/layout.js";

const groups = (n: number): LayoutGroup[] => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `Group ${i}`, level: i + 1 }));
const projects = (n: number, groupCount: number): LayoutProject[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${String(i).padStart(2, "0")}`, group: `g${i % groupCount}` }));

const overlaps = (a: District, b: District) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.z - b.z) < (a.depth + b.depth) / 2;

describe("world layout", () => {
  it("walks a square spiral from the middle without repeating a cell", () => {
    const cells = spiralCells(12);
    expect(cells.slice(0, 5)).toEqual([[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1]]);
    expect(new Set(cells.map((c) => c.join(","))).size).toBe(12);
  });

  it("is the same for the same state, whatever the input order", () => {
    const g = groups(4);
    const p = projects(14, 4);
    expect(computeLayout([...g].reverse(), [...p].reverse()).slots).toEqual(computeLayout(g, p).slots);
    expect(computeLayout(g, p)).toEqual(computeLayout(g, p));
  });

  it("keeps districts apart and every project slot inside its own district, with 30 projects", () => {
    const layout = computeLayout(groups(5), projects(30, 5));
    expect(layout.districts).toHaveLength(5);
    expect(layout.slots).toHaveLength(30);
    for (const a of layout.districts) for (const b of layout.districts) if (a !== b) expect(overlaps(a, b)).toBe(false);
    for (const slot of layout.slots) {
      const d = layout.districts.find((x) => x.id === slot.groupId);
      expect(d).toBeDefined();
      expect(Math.abs(slot.x - (d?.x ?? 0))).toBeLessThan((d?.width ?? 0) / 2);
      expect(Math.abs(slot.z - (d?.z ?? 0))).toBeLessThan((d?.depth ?? 0) / 2);
    }
    expect(new Set(layout.slots.map((s) => `${s.x},${s.z}`)).size).toBe(30);
  });

  it("joins neighbouring districts with a road that runs from edge to edge", () => {
    const layout = computeLayout(groups(3), projects(6, 3));
    expect(layout.roads.length).toBeGreaterThanOrEqual(2);
    for (const road of layout.roads) {
      const [a, b] = road.points;
      expect(a.x === b.x || a.z === b.z).toBe(true);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0);
    }
  });

  it("does not move the other districts when a project joins one", () => {
    const g = groups(3);
    const before = computeLayout(g, projects(6, 3));
    const after = computeLayout(g, [...projects(6, 3), { id: "p99", group: "g2" }]);
    for (const d of before.districts.filter((x) => x.id !== "g2")) {
      const same = after.districts.find((x) => x.id === d.id);
      expect([same?.x, same?.z]).toEqual([d.x, d.z]);
    }
    for (const slot of before.slots.filter((s) => s.groupId !== "g2")) {
      expect(after.slots.find((s) => s.projectId === slot.projectId)).toEqual(slot);
    }
  });

  it("gives colours by the group's place in the state and ignores projects of unknown groups", () => {
    const layout = computeLayout(groups(3).reverse(), [...projects(3, 3), { id: "zz", group: "nope" }]);
    expect(layout.slots.map((s) => s.projectId)).not.toContain("zz");
    expect(layout.districts.find((d) => d.id === "g0")?.colorIndex).toBe(2);
  });

  it("handles an empty world", () => {
    const layout = computeLayout([], []);
    expect(layout.districts).toEqual([]);
    expect(layout.radius).toBeGreaterThan(0);
  });
});
