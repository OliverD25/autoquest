import { BufferAttribute, BufferGeometry, CircleGeometry, Color, DoubleSide, Group, Line, LineDashedMaterial, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { themeColor } from "../theme.js";
import type { ToolLink } from "../tools/model.js";
import type { WorldLayout } from "./layout.js";
import { floorPlan, routeAll, type Pt, type Route } from "./routes.js";

/** Heights above the plate top (y 0). Road beds reach 0.1, so everything sits just above them and never rises further. */
const Y = { deck: 0.11, halo: 0.12, core: 0.125, bridge: 0.13, pad: 0.135, dot: 0.14 };
const WIDTH = { core: 0.12, plain: 0.07, halo: 0.42, bridge: 0.24, deck: 0.62 };
const PAD = 0.2;
/** World units per second, so every dot moves at the same speed whatever the length of its line. */
const DOT_SPEED = 2.4;
const DASH = { dash: 0.45, gap: 0.35 };

type Travel = { points: Pt[]; cum: number[]; dot: Mesh; halo: Mesh; offset: number };

/** A flat band of this width along the line, mitred at the corners. */
export function flatStrip(points: readonly Pt[], width: number, y: number): BufferGeometry {
  const half = width / 2;
  const positions: number[] = [];
  const index: number[] = [];
  points.forEach((p, k) => {
    const a = points[Math.max(0, k - 1)] as Pt;
    const b = points[Math.min(points.length - 1, k + 1)] as Pt;
    const dir = (s: Pt, e: Pt) => {
      const len = Math.hypot(e.x - s.x, e.z - s.z) || 1;
      return { x: (e.x - s.x) / len, z: (e.z - s.z) / len };
    };
    const u = k === 0 ? dir(p, b) : dir(a, p);
    const v = k === points.length - 1 ? u : dir(p, b);
    const n = { x: -(u.z + v.z), z: u.x + v.x };
    const len = Math.hypot(n.x, n.z) || 1;
    const scale = half / Math.max(0.2, (n.x * -u.z + n.z * u.x) / len);
    positions.push(p.x + (n.x / len) * scale, y, p.z + (n.z / len) * scale, p.x - (n.x / len) * scale, y, p.z - (n.z / len) * scale);
    if (k > 0) index.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  return geometry;
}

function cumulative(points: readonly Pt[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Pt;
    const b = points[i] as Pt;
    out.push((out[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return out;
}

function pointAt(points: readonly Pt[], cum: readonly number[], s: number): Pt {
  for (let i = 1; i < points.length; i++) {
    if (s <= (cum[i] ?? 0)) {
      const a = points[i - 1] as Pt;
      const b = points[i] as Pt;
      const k = (s - (cum[i - 1] ?? 0)) / ((cum[i] ?? 0) - (cum[i - 1] ?? 0) || 1);
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    }
  }
  return points[points.length - 1] ?? { x: 0, z: 0 };
}

/**
 * The lines of the shared tools, drawn flat on the floor like circuit traces: from the project where a tool was born to each
 * project with a proven use of it, around the buildings, with a flat bridge over the gap between two plates. The Cyberpunk
 * look glows and sends a light dot along the trace; the Minimal look draws a thin plain line. A use whose proof is gone is a
 * grey dashed line. It owns its geometry and materials and frees them in dispose().
 */
export class LinksLayer {
  readonly group = new Group();
  private travelling: Travel[] = [];
  private owned: Array<{ dispose: () => void }> = [];
  private routeKey = "";
  private routes: Route[] = [];

  /** Draws the traces again. The scene calls it whenever the model or the layout changes, so the traces follow the things. */
  set(links: readonly ToolLink[], layout: WorldLayout): void {
    this.clear();
    const plan = floorPlan(layout);
    const asks = links.map((l) => ({ key: `${l.tool}|${l.to}|${l.from}`, from: l.from, to: l.to }));
    const key = JSON.stringify([plan, asks]);
    if (key !== this.routeKey) {
      this.routeKey = key;
      this.routes = routeAll(plan, asks);
    }
    const glow = themeColor("--link-glow") === "1";
    const muted = themeColor("--muted") || "#8fa3b8";
    const deck = themeColor("--panel") || "#111922";
    const byKey = new Map(links.map((l) => [`${l.tool}|${l.to}|${l.from}`, l]));
    this.routes.forEach((route, i) => {
      const link = byKey.get(route.key);
      if (!link) return;
      for (const bridge of route.bridges) this.addStrip(bridge, WIDTH.deck, Y.deck, deck, 1);
      if (link.lost) this.addLost(route, muted);
      else this.addTrace(route, link.colour, glow, i / Math.max(1, this.routes.length));
    });
  }

  private keep<T extends { dispose: () => void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  private addStrip(points: readonly Pt[], width: number, y: number, colour: Color | string, opacity: number): void {
    const see = opacity < 1;
    const material = this.keep(new MeshBasicMaterial({ color: new Color(colour), transparent: see, opacity, depthWrite: !see, side: DoubleSide }));
    this.group.add(new Mesh(this.keep(flatStrip(points, width, y)), material));
  }

  private addPads(points: readonly Pt[], colour: Color): void {
    const disc = this.keep(new CircleGeometry(PAD, 20).rotateX(-Math.PI / 2));
    const material = this.keep(new MeshBasicMaterial({ color: colour }));
    for (const p of [points[0], points[points.length - 1]]) {
      if (!p) continue;
      const pad = new Mesh(disc, material);
      pad.position.set(p.x, Y.pad, p.z);
      this.group.add(pad);
    }
  }

  private addLost(route: Route, colour: string): void {
    const geometry = this.keep(new BufferGeometry().setFromPoints(route.points.map((p) => new Vector3(p.x, Y.core, p.z))));
    const material = this.keep(new LineDashedMaterial({ color: new Color(colour), dashSize: DASH.dash, gapSize: DASH.gap, transparent: true, opacity: 0.8 }));
    const line = new Line(geometry, material);
    line.computeLineDistances();
    this.group.add(line);
    this.addPads(route.points, new Color(colour));
  }

  private addTrace(route: Route, colour: string, glow: boolean, offset: number): void {
    const base = new Color(colour);
    if (!glow) base.multiplyScalar(0.7);
    this.addStrip(route.points, glow ? WIDTH.core : WIDTH.plain, Y.core, base, 1);
    for (const bridge of route.bridges) this.addStrip(bridge, WIDTH.bridge, Y.bridge, base, 1);
    this.addPads(route.points, base);
    if (!glow) return;
    this.addStrip(route.points, WIDTH.halo, Y.halo, base, 0.22);
    const disc = this.keep(new CircleGeometry(1, 16).rotateX(-Math.PI / 2));
    const dot = new Mesh(disc, this.keep(new MeshBasicMaterial({ color: 0xffffff })));
    dot.scale.setScalar(0.16);
    const glowDisc = new Mesh(disc, this.keep(new MeshBasicMaterial({ color: base, transparent: true, opacity: 0.45, depthWrite: false })));
    glowDisc.scale.setScalar(0.42);
    this.group.add(dot, glowDisc);
    this.travelling.push({ points: route.points, cum: cumulative(route.points), dot, halo: glowDisc, offset });
  }

  /** Moves the light dots. With reduced motion they are hidden, and the traces stay. */
  step(seconds: number, still: boolean): void {
    for (const t of this.travelling) {
      t.dot.visible = !still;
      t.halo.visible = !still;
      if (still) continue;
      const length = t.cum[t.cum.length - 1] ?? 0;
      if (length <= 0) continue;
      const at = pointAt(t.points, t.cum, (seconds * DOT_SPEED + t.offset * length) % length);
      t.dot.position.set(at.x, Y.dot + 0.005, at.z);
      t.halo.position.set(at.x, Y.dot, at.z);
    }
  }

  private clear(): void {
    this.group.clear();
    this.travelling = [];
    for (const thing of this.owned) thing.dispose();
    this.owned = [];
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
