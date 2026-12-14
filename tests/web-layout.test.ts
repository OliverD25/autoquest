import { describe, expect, it } from "vitest";
import { computeLayout, DISTRICT_PADDING, FOOTPRINT, SLOT, spiralCells, type District, type LayoutGroup, type LayoutProject } from "../web/src/world/layout.js";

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

  it("keeps things a slot apart, with a clear gap between them and to the plate edge", () => {
    const layout = computeLayout(groups(2), projects(12, 2));
    for (const a of layout.slots) {
      for (const b of layout.slots) {
        if (a === b || a.groupId !== b.groupId) continue;
        expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z))).toBeGreaterThanOrEqual(FOOTPRINT * 2 - 1e-9);
      }
      const d = layout.districts.find((x) => x.id === a.groupId);
      expect((d?.width ?? 0) / 2 - Math.abs(a.x - (d?.x ?? 0)) - FOOTPRINT / 2).toBeGreaterThanOrEqual(DISTRICT_PADDING);
      expect((d?.depth ?? 0) / 2 - Math.abs(a.z - (d?.z ?? 0)) - FOOTPRINT / 2).toBeGreaterThanOrEqual(DISTRICT_PADDING);
    }
  });

  it("puts taller towers toward the back (low x and z) of their district", () => {
    const list = [
      { id: "a", group: "g0", level: 3 },
      { id: "b", group: "g0", level: 18 },
      { id: "c", group: "g0", level: 9 },
      { id: "d", group: "g0", level: 12 },
    ];
    const slots = computeLayout(groups(1), list).slots;
    const order = [...slots].sort((p, q) => p.z - q.z || p.x - q.x).map((s) => s.projectId);
    expect(order).toEqual(["b", "d", "c", "a"]);
  });

  it("makes a district with no projects a small plate marked empty", () => {
    const layout = computeLayout(groups(2), [{ id: "p", group: "g0" }, { id: "q", group: "g0" }, { id: "r", group: "g0" }]);
    const [full, empty] = [layout.districts.find((d) => d.id === "g0"), layout.districts.find((d) => d.id === "g1")];
    expect(empty?.empty).toBe(true);
    expect(full?.empty).toBe(false);
    expect((empty?.width ?? 99) * (empty?.depth ?? 99)).toBeLessThan((full?.width ?? 0) * (full?.depth ?? 0));
  });

  it("keeps the things of a 2x2 district apart on the ground by a clear footprint, and off the view diagonal", () => {
    const four = [18, 12, 9, 3].map((level, i) => ({ id: `t${i}`, group: "g0", level }));
    const slots = computeLayout(groups(1), four).slots;
    expect(slots).toHaveLength(4);
    for (const a of slots) {
      for (const b of slots) {
        if (a === b) continue;
        const gapX = Math.abs(a.x - b.x) - FOOTPRINT;
        const gapZ = Math.abs(a.z - b.z) - FOOTPRINT;
        expect(Math.max(gapX, gapZ)).toBeGreaterThanOrEqual(FOOTPRINT - 1e-9);
        expect(Math.abs(Math.abs(a.x - b.x) - Math.abs(a.z - b.z))).toBeGreaterThan(1);
      }
    }
  });

  it("sizes a plate to its slots: one project gets a plate only a little larger than a slot, an empty group the smallest", () => {
    const layout = computeLayout(groups(3), [{ id: "p", group: "g0" }, ...Array.from({ length: 4 }, (_, i) => ({ id: `q${i}`, group: "g1" }))]);
    const area = (id: string) => {
      const d = layout.districts.find((x) => x.id === id);
      return (d?.width ?? 0) * (d?.depth ?? 0);
    };
    const one = layout.districts.find((x) => x.id === "g0");
    expect(one?.width).toBeLessThanOrEqual(SLOT + DISTRICT_PADDING * 2);
    expect(area("g2")).toBeLessThan(area("g0"));
    expect(area("g0")).toBeLessThan(area("g1") / 3);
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
