import { describe, expect, it } from "vitest";
import { computeLayout, FOOTPRINT, type LayoutGroup, type LayoutProject } from "../web/src/world/layout.js";
import { clipToBox, floorPlan, LANE, offsetLine, overlapLength, routeAll, simplify, type Box, type FloorPlan, type Pt, type Route } from "../web/src/world/routes.js";

const groups: LayoutGroup[] = [
  { id: "g1", name: "One", level: 3 },
  { id: "g2", name: "Two", level: 2 },
  { id: "g3", name: "Three", level: 1 },
];
const projects: LayoutProject[] = [
  ...["a", "b", "c", "d", "e", "f", "g"].map((id, i) => ({ id, group: "g1", level: 10 - i })),
  { id: "h", group: "g2", level: 4 },
  { id: "i", group: "g2", level: 3 },
  { id: "j", group: "g3", level: 2 },
];
const layout = computeLayout(groups, projects);
const plan = floorPlan(layout);
const asks = [
  { key: "kit|e|a", from: "a", to: "e" },
  { key: "kit|g|a", from: "a", to: "g" },
  { key: "kit|i|a", from: "a", to: "i" },
  { key: "net|j|c", from: "c", to: "j" },
  { key: "net|b|c", from: "c", to: "b" },
];

function segments(points: Pt[]): Array<[Pt, Pt]> {
  return points.slice(1).map((p, i) => [points[i] as Pt, p]);
}

function footprint(id: string, shrink: number): Box {
  const b = plan.buildings.find((x) => x.id === id);
  if (!b) throw new Error(id);
  return { x0: b.x - b.half + shrink, z0: b.z - b.half + shrink, x1: b.x + b.half - shrink, z1: b.z + b.half - shrink };
}

function onEdge(p: Pt, b: Box): boolean {
  const near = (a: number, c: number) => Math.abs(a - c) < 1e-6;
  const inside = p.x >= b.x0 - 1e-6 && p.x <= b.x1 + 1e-6 && p.z >= b.z0 - 1e-6 && p.z <= b.z1 + 1e-6;
  return inside && (near(p.x, b.x0) || near(p.x, b.x1) || near(p.z, b.z0) || near(p.z, b.z1));
}

/** How many separate stretches of the line run outside every plate, sampled every 0.05 units. */
function offPlateRuns(route: Route, floor: FloorPlan): number {
  let runs = 0;
  let off = false;
  for (const [a, b] of segments(route.points)) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n;
      const z = a.z + ((b.z - a.z) * k) / n;
      const now = !floor.plates.some((p) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1);
      if (now && !off) runs++;
      off = now;
    }
  }
  return runs;
}

describe("floor traces: the router", () => {
  const routes = routeAll(plan, asks);

  it("finds a route for every asked line, from a pad on one building edge to a pad on the other", () => {
    expect(routes.map((r) => r.key)).toEqual([...asks.map((a) => a.key)].sort());
    for (const r of routes) {
      const ask = asks.find((a) => a.key === r.key);
      if (!ask) throw new Error(r.key);
      expect(onEdge(r.points[0] as Pt, footprint(ask.from, 0))).toBe(true);
      expect(onEdge(r.points[r.points.length - 1] as Pt, footprint(ask.to, 0))).toBe(true);
    }
  });

  it("uses straight pieces at multiples of 45° only", () => {
    for (const r of routes) {
      for (const [a, b] of segments(r.points)) {
        const dx = Math.abs(b.x - a.x);
        const dz = Math.abs(b.z - a.z);
        expect(dx < 1e-6 || dz < 1e-6 || Math.abs(dx - dz) < 1e-6).toBe(true);
      }
    }
  });

  it("never runs under a building", () => {
    for (const r of routes) {
      for (const [a, b] of segments(r.points)) {
        for (const building of plan.buildings) expect({ key: r.key, building: building.id, hit: clipToBox(a, b, footprint(building.id, 1e-3)) }).toMatchObject({ hit: null });
      }
    }
  });

  it("gives the same routes for the same input, whatever the order of the asks", () => {
    expect(routeAll(plan, [...asks].reverse())).toEqual(routes);
    expect(routeAll(floorPlan(computeLayout(groups, projects)), asks)).toEqual(routes);
  });

  it("lays lines that share a stretch side by side, a lane apart, never on top of each other", () => {
    for (const x of routes) for (const y of routes) if (x !== y) expect(overlapLength(x.points, y.points)).toBeLessThan(1e-6);
    // Both lines leave building a by the same diagonal; the later one (by key) moves over by one lane.
    const first = routes.find((r) => r.key === "kit|e|a");
    const second = routes.find((r) => r.key === "kit|i|a");
    if (!first || !second) throw new Error("two lines from a");
    const lanes = segments(first.points).flatMap(([a, b]) =>
      segments(second.points).map(([c, d]) => {
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        const parallel = Math.abs(u.x * (d.z - c.z) - u.z * (d.x - c.x)) < 1e-6;
        return parallel ? Math.abs((c.x - a.x) * u.z - (c.z - a.z) * u.x) : Infinity;
      }),
    );
    expect(lanes.some((d) => Math.abs(d - LANE) < 1e-6)).toBe(true);
  });

  it("crosses the gap between two plates as exactly one bridge, from one plate edge to the other", () => {
    const cross = routes.filter((r) => {
      const ask = asks.find((a) => a.key === r.key);
      return plan.buildings.find((b) => b.id === ask?.from)?.plate !== plan.buildings.find((b) => b.id === ask?.to)?.plate;
    });
    expect(cross.map((r) => r.key)).toEqual(["kit|i|a", "net|j|c"]);
    for (const r of cross) {
      expect(r.bridges).toHaveLength(1);
      expect(offPlateRuns(r, plan)).toBe(1);
      const bridge = r.bridges[0] as Pt[];
      const ask = asks.find((a) => a.key === r.key);
      const plateOf = (id: string | undefined) => plan.plates[plan.buildings.find((b) => b.id === id)?.plate ?? -1] as Box;
      expect(onEdge(bridge[0] as Pt, plateOf(ask?.from))).toBe(true);
      expect(onEdge(bridge[bridge.length - 1] as Pt, plateOf(ask?.to))).toBe(true);
    }
    for (const r of routes) if (!cross.includes(r)) expect(r.bridges).toEqual([]);
  });

  it("skips a line whose end is not on the floor", () => {
    expect(routeAll(plan, [{ key: "x", from: "a", to: "nobody" }])).toEqual([]);
    expect(routeAll({ plates: [], buildings: [] }, asks)).toEqual([]);
  });
});

describe("floor traces: line helpers", () => {
  it("drops points in the middle of a straight run", () => {
    expect(simplify([{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 2, z: 0 }, { x: 3, z: 1 }])).toEqual([{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 3, z: 1 }]);
  });

  it("moves a line sideways and keeps every piece parallel to the original", () => {
    const line = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 6, z: 2 }, { x: 6, z: 5 }];
    const moved = offsetLine(line, 0.2);
    segments(line).forEach(([a, b], i) => {
      const [c, d] = segments(moved)[i] as [Pt, Pt];
      expect(Math.abs((b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x))).toBeLessThan(1e-9);
    });
    expect(moved[0]?.z).toBeCloseTo(0.2);
    expect(moved[3]?.x).toBeCloseTo(5.8);
  });

  it("measures where two lines lie on top of each other", () => {
    expect(overlapLength([{ x: 0, z: 0 }, { x: 4, z: 0 }], [{ x: 3, z: 0 }, { x: 1, z: 0 }])).toBeCloseTo(2);
    expect(overlapLength([{ x: 0, z: 0 }, { x: 4, z: 0 }], [{ x: 0, z: 0.2 }, { x: 4, z: 0.2 }])).toBe(0);
  });

  it("keeps the footprint of the layout", () => {
    expect(plan.buildings.every((b) => b.half === FOOTPRINT / 2)).toBe(true);
  });
});
