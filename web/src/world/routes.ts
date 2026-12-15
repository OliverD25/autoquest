/**
 * The routes of the tool lines on the floor: straight pieces with 45° corners only, around every building, from a pad at the
 * base edge of one building to a pad at the base edge of another. Pure: no three.js, so the tests can check every route.
 */
import { FOOTPRINT, type WorldLayout } from "./layout.js";

export type Pt = { x: number; z: number };
export type Box = { x0: number; z0: number; x1: number; z1: number };
export type FloorBuilding = { id: string; x: number; z: number; half: number; plate: number };
export type FloorPlan = { plates: Box[]; buildings: FloorBuilding[] };
export type RouteAsk = { key: string; from: string; to: string };
/** `bridges` are the pieces of the route between two plates, from one plate edge to the other. */
export type Route = { key: string; points: Pt[]; bridges: Pt[][] };

export const GRID = 0.55;
/** Clear floor kept around a building footprint. */
export const MARGIN = 0.3;
/** Distance between two traces that share a stretch, like wires in a ribbon. */
export const LANE = 0.2;
const LANES = [0, 1, -1, 2, -2];
const PLATE_INSET = GRID * 0.3;
/** A step over the gap between plates costs this much more, so a route crosses the gap once, by the shortest bridge. */
const GAP_COST = 4;
const TURN_COST = [0, 0.35, 1];
const DIRS: ReadonlyArray<readonly [number, number]> = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const SIDES = [0, 2, 4, 6];
const EPS = 1e-6;

type Grid = { i0: number; j0: number; cols: number; rows: number; region: Int16Array; blocked: Uint8Array };

function turnSteps(a: number, b: number): number {
  const d = Math.abs(a - b) % 8;
  return Math.min(d, 8 - d);
}

function inBox(b: Box, x: number, z: number, inset = 0): boolean {
  return x > b.x0 + inset && x < b.x1 - inset && z > b.z0 + inset && z < b.z1 - inset;
}

function buildGrid(plan: FloorPlan): Grid {
  const xs = plan.plates.flatMap((p) => [p.x0, p.x1]);
  const zs = plan.plates.flatMap((p) => [p.z0, p.z1]);
  const i0 = Math.floor(Math.min(...xs) / GRID) - 2;
  const j0 = Math.floor(Math.min(...zs) / GRID) - 2;
  const cols = Math.ceil(Math.max(...xs) / GRID) + 2 - i0 + 1;
  const rows = Math.ceil(Math.max(...zs) / GRID) + 2 - j0 + 1;
  const region = new Int16Array(cols * rows).fill(-1);
  const blocked = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = (i0 + i) * GRID;
      const z = (j0 + j) * GRID;
      const n = j * cols + i;
      region[n] = plan.plates.findIndex((p) => inBox(p, x, z, PLATE_INSET));
      if (plan.buildings.some((b) => Math.abs(x - b.x) < b.half + MARGIN && Math.abs(z - b.z) < b.half + MARGIN)) blocked[n] = 1;
    }
  }
  return { i0, j0, cols, rows, region, blocked };
}

type Door = { node: number; side: number; pad: Pt; door: Pt };

/** For each side of the building: the pad on its base edge and the first free grid node straight out from it. */
function doorsOf(grid: Grid, b: FloorBuilding): Door[] {
  const ci = Math.round(b.x / GRID);
  const cj = Math.round(b.z / GRID);
  const doors: Door[] = [];
  for (const side of SIDES) {
    const [dx, dz] = DIRS[side] ?? [0, 0];
    for (let k = 1; k < 12; k++) {
      const i = ci + dx * k - grid.i0;
      const j = cj + dz * k - grid.j0;
      if (i < 0 || j < 0 || i >= grid.cols || j >= grid.rows) break;
      const node = j * grid.cols + i;
      if (grid.blocked[node]) continue;
      doors.push({ node, side, pad: { x: ci * GRID + dx * b.half, z: cj * GRID + dz * b.half }, door: { x: (ci + dx * k) * GRID, z: (cj + dz * k) * GRID } });
      break;
    }
  }
  return doors;
}

class Heap {
  private items: Array<[number, number]> = [];
  get size(): number {
    return this.items.length;
  }
  private less(a: [number, number], b: [number, number]): boolean {
    return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  }
  push(item: [number, number]): void {
    const h = this.items;
    h.push(item);
    for (let i = h.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (!this.less(h[i] as [number, number], h[parent] as [number, number])) break;
      [h[i], h[parent]] = [h[parent] as [number, number], h[i] as [number, number]];
      i = parent;
    }
  }
  pop(): [number, number] | undefined {
    const h = this.items;
    const top = h[0];
    const last = h.pop();
    if (h.length > 0 && last) {
      h[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && this.less(h[l] as [number, number], h[m] as [number, number])) m = l;
        if (r < h.length && this.less(h[r] as [number, number], h[m] as [number, number])) m = r;
        if (m === i) break;
        [h[i], h[m]] = [h[m] as [number, number], h[i] as [number, number]];
        i = m;
      }
    }
    return top;
  }
}

/** A* over the grid in 8 directions, with a cost for each turn and no turn sharper than 90°. */
function search(grid: Grid, from: FloorBuilding, to: FloorBuilding): Pt[] | null {
  const pa = from.plate;
  const pb = to.plate;
  const allowed = (n: number) => !grid.blocked[n] && (grid.region[n] === pa || grid.region[n] === pb || (pa !== pb && grid.region[n] === -1));
  const starts = doorsOf(grid, from).filter((d) => allowed(d.node));
  const goals = doorsOf(grid, to).filter((d) => allowed(d.node));
  if (starts.length === 0 || goals.length === 0) return null;
  const count = grid.cols * grid.rows * 8;
  const GOAL = count;
  const g = new Float64Array(count + 1).fill(Infinity);
  const prev = new Int32Array(count + 1).fill(-1);
  const goalDoor = new Map(goals.map((d) => [d.node, d]));
  let reached: Door | null = null;
  const h = (n: number) => {
    const i = n % grid.cols;
    const j = Math.floor(n / grid.cols);
    let best = Infinity;
    for (const d of goals) {
      const di = Math.abs(i - (d.node % grid.cols));
      const dj = Math.abs(j - Math.floor(d.node / grid.cols));
      best = Math.min(best, Math.max(di, dj) + (Math.SQRT2 - 1) * Math.min(di, dj));
    }
    return best;
  };
  const heap = new Heap();
  for (const d of starts) {
    const s = d.node * 8 + d.side;
    g[s] = 0;
    heap.push([h(d.node), s]);
  }
  const goalSide = new Map<number, number>();
  while (heap.size > 0) {
    const [f, s] = heap.pop() as [number, number];
    if (s === GOAL) {
      reached = goalDoor.get(goalSide.get(GOAL) ?? -1) ?? null;
      break;
    }
    const gs = g[s] ?? Infinity;
    if (f - (s === GOAL ? 0 : h(Math.floor(s / 8))) > gs + EPS) continue;
    const node = Math.floor(s / 8);
    const dir = s % 8;
    const door = goalDoor.get(node);
    if (door) {
      const inward = (door.side + 4) % 8;
      const t = turnSteps(dir, inward);
      if (t <= 2 && gs + (TURN_COST[t] ?? 0) < (g[GOAL] ?? Infinity)) {
        g[GOAL] = gs + (TURN_COST[t] ?? 0);
        prev[GOAL] = s;
        goalSide.set(GOAL, node);
        heap.push([g[GOAL] as number, GOAL]);
      }
    }
    const i = node % grid.cols;
    const j = Math.floor(node / grid.cols);
    for (let nd = 0; nd < 8; nd++) {
      const t = turnSteps(dir, nd);
      if (t > 2) continue;
      const [dx, dz] = DIRS[nd] ?? [0, 0];
      const ni = i + dx;
      const nj = j + dz;
      if (ni < 0 || nj < 0 || ni >= grid.cols || nj >= grid.rows) continue;
      const next = nj * grid.cols + ni;
      if (!allowed(next)) continue;
      if (dx !== 0 && dz !== 0 && (!allowed(j * grid.cols + ni) || !allowed(nj * grid.cols + i))) continue;
      const step = (dx !== 0 && dz !== 0 ? Math.SQRT2 : 1) * (grid.region[next] === -1 ? GAP_COST : 1);
      const ns = next * 8 + nd;
      const ng = gs + step + (TURN_COST[t] ?? 0);
      if (ng + EPS < (g[ns] ?? Infinity)) {
        g[ns] = ng;
        prev[ns] = s;
        heap.push([ng + h(next), ns]);
      }
    }
  }
  if (!reached) return null;
  const nodes: number[] = [];
  for (let s = prev[GOAL] ?? -1; s >= 0; s = prev[s] ?? -1) nodes.push(Math.floor(s / 8));
  nodes.reverse();
  const first = starts.find((d) => d.node === nodes[0]);
  if (!first) return null;
  const at = (n: number): Pt => ({ x: (grid.i0 + (n % grid.cols)) * GRID, z: (grid.j0 + Math.floor(n / grid.cols)) * GRID });
  return simplify([first.pad, ...nodes.map(at), reached.pad]);
}

/** Drops the points in the middle of a straight run. */
export function simplify(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < EPS && Math.abs(last.z - p.z) < EPS) continue;
    const before = out[out.length - 2];
    if (before && last && Math.abs((last.x - before.x) * (p.z - last.z) - (last.z - before.z) * (p.x - last.x)) < EPS) out[out.length - 1] = p;
    else out.push(p);
  }
  return out;
}

/** The same line moved sideways by `d` (left of the travel direction is positive). Parallel pieces keep their directions. */
export function offsetLine(points: Pt[], d: number): Pt[] {
  if (d === 0 || points.length < 2) return points.map((p) => ({ ...p }));
  const unit = (a: Pt, b: Pt) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  };
  return points.map((p, k) => {
    const a = points[Math.max(0, k - 1)] as Pt;
    const b = points[Math.min(points.length - 1, k + 1)] as Pt;
    const u = k === 0 ? unit(p, b) : unit(a, p);
    const v = k === points.length - 1 ? unit(a, p) : unit(p, b);
    const nu = { x: -u.z, z: u.x };
    const nv = { x: -v.z, z: v.x };
    const sum = { x: nu.x + nv.x, z: nu.z + nv.z };
    const len = Math.hypot(sum.x, sum.z) || 1;
    const m = { x: sum.x / len, z: sum.z / len };
    const scale = d / Math.max(0.2, m.x * nu.x + m.z * nu.z);
    return { x: p.x + m.x * scale, z: p.z + m.z * scale };
  });
}

/** Length of the stretches where two lines lie on top of each other. */
export function overlapLength(a: Pt[], b: Pt[]): number {
  let total = 0;
  for (let i = 1; i < a.length; i++) {
    const p = a[i - 1] as Pt;
    const q = a[i] as Pt;
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    if (len < EPS) continue;
    const u = { x: (q.x - p.x) / len, z: (q.z - p.z) / len };
    for (let j = 1; j < b.length; j++) {
      const r = b[j - 1] as Pt;
      const s = b[j] as Pt;
      const cross = (x: Pt) => (x.x - p.x) * u.z - (x.z - p.z) * u.x;
      if (Math.abs(cross(r)) > 1e-4 || Math.abs(cross(s)) > 1e-4) continue;
      const tr = (r.x - p.x) * u.x + (r.z - p.z) * u.z;
      const ts = (s.x - p.x) * u.x + (s.z - p.z) * u.z;
      total += Math.max(0, Math.min(len, Math.max(tr, ts)) - Math.max(0, Math.min(tr, ts)));
    }
  }
  return total;
}

/** Where a straight piece runs inside the box, as a share of its length (Liang-Barsky), or null. */
export function clipToBox(p: Pt, q: Pt, b: Box): [number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = q.x - p.x;
  const dz = q.z - p.z;
  for (const [num, den] of [[p.x - b.x0, -dx], [b.x1 - p.x, dx], [p.z - b.z0, -dz], [b.z1 - p.z, dz]] as const) {
    if (Math.abs(den) < EPS) {
      if (num < 0) return null;
      continue;
    }
    const t = num / den;
    if (den < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
  }
  return t0 < t1 ? [t0, t1] : null;
}

function lengths(points: Pt[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Pt;
    const b = points[i] as Pt;
    out.push((out[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return out;
}

/** The part of the line between two distances along it. */
export function slice(points: Pt[], from: number, to: number): Pt[] {
  const cum = lengths(points);
  const at = (s: number): Pt => {
    for (let i = 1; i < points.length; i++) {
      if (s <= (cum[i] ?? 0) + EPS) {
        const a = points[i - 1] as Pt;
        const b = points[i] as Pt;
        const seg = (cum[i] ?? 0) - (cum[i - 1] ?? 0) || 1;
        const k = (s - (cum[i - 1] ?? 0)) / seg;
        return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
      }
    }
    return { ...(points[points.length - 1] as Pt) };
  };
  const inner = points.filter((_, i) => (cum[i] ?? 0) > from + EPS && (cum[i] ?? 0) < to - EPS);
  return [at(from), ...inner, at(to)];
}

/** From where the line last leaves the first plate to where it first enters the second one. */
function bridgeOf(points: Pt[], a: Box, b: Box): Pt[] | null {
  const cum = lengths(points);
  let enter = Infinity;
  for (let i = 1; i < points.length && enter === Infinity; i++) {
    const t = clipToBox(points[i - 1] as Pt, points[i] as Pt, b);
    if (t) enter = (cum[i - 1] ?? 0) + t[0] * ((cum[i] ?? 0) - (cum[i - 1] ?? 0));
  }
  let leave = -Infinity;
  for (let i = 1; i < points.length; i++) {
    const t = clipToBox(points[i - 1] as Pt, points[i] as Pt, a);
    if (!t) continue;
    const s = (cum[i - 1] ?? 0) + t[1] * ((cum[i] ?? 0) - (cum[i - 1] ?? 0));
    if (s <= enter) leave = Math.max(leave, s);
  }
  if (!Number.isFinite(enter) || !Number.isFinite(leave) || enter - leave < EPS) return null;
  return slice(points, leave, enter);
}

/**
 * Routes every asked line in the order of its key. Lines that would lie on top of an earlier one move sideways by a lane, so
 * shared stretches look like a ribbon of wires. The same plan and asks always give the same routes.
 */
export function routeAll(plan: FloorPlan, asks: readonly RouteAsk[]): Route[] {
  if (plan.plates.length === 0) return [];
  const grid = buildGrid(plan);
  const byId = new Map(plan.buildings.map((b) => [b.id, b]));
  const placed: Pt[][] = [];
  const routes: Route[] = [];
  const order = [...asks].sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  for (const ask of order) {
    const from = byId.get(ask.from);
    const to = byId.get(ask.to);
    if (!from || !to || from === to) continue;
    const base = search(grid, from, to);
    if (!base) continue;
    let best = base;
    let bestOverlap = Infinity;
    for (const lane of LANES) {
      const line = offsetLine(base, lane * LANE);
      const overlap = placed.reduce((sum, other) => sum + overlapLength(line, other), 0);
      if (overlap < bestOverlap - EPS) [best, bestOverlap] = [line, overlap];
      if (overlap < EPS) break;
    }
    placed.push(best);
    const pa = plan.plates[from.plate];
    const pb = plan.plates[to.plate];
    const bridge = from.plate !== to.plate && pa && pb ? bridgeOf(best, pa, pb) : null;
    routes.push({ key: ask.key, points: best, bridges: bridge ? [bridge] : [] });
  }
  return routes;
}

/** The floor of the world as the router sees it: every plate and the footprint of every thing on it. */
export function floorPlan(layout: WorldLayout): FloorPlan {
  const plates = layout.districts.map((d) => ({ x0: d.x - d.width / 2, z0: d.z - d.depth / 2, x1: d.x + d.width / 2, z1: d.z + d.depth / 2 }));
  const buildings = layout.slots.map((s) => ({ id: s.projectId, x: s.x, z: s.z, half: FOOTPRINT / 2, plate: layout.districts.findIndex((d) => d.id === s.groupId) }));
  return { plates, buildings };
}
