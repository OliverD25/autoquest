import { BufferGeometry, Color, Group, Line, LineDashedMaterial, Mesh, MeshBasicMaterial, QuadraticBezierCurve3, SphereGeometry, TubeGeometry, Vector3 } from "three";
import { themeColor } from "../theme.js";
import type { ToolLink } from "../tools/model.js";

/** Where a project's thing stands and how tall it is, in world units. */
export type LinkEnd = { x: number; z: number; top: number };

const LIFT = 0.5;
const STEPS = 48;
const DOT_SPEED = 0.14;
const DASH = { dash: 0.45, gap: 0.35 };

type Travel = { curve: QuadraticBezierCurve3; dot: Mesh; halo: Mesh; offset: number };

/**
 * The lines of the shared tools: an arc over the plates from the project where a tool was born to each project with a proven
 * use of it. The Cyberpunk look glows and sends a light dot along the arc; the Minimal look draws a thin plain line. A use whose
 * proof is gone is a grey dashed line. It owns its geometry and materials and frees them in dispose().
 */
export class LinksLayer {
  readonly group = new Group();
  private travelling: Travel[] = [];
  private owned: Array<{ dispose: () => void }> = [];

  constructor(private readonly where: (projectId: string) => LinkEnd | null) {}

  /** Draws the lines again for the given links. The scene calls it whenever the model or the layout changes, so the lines follow the things. */
  set(links: readonly ToolLink[]): void {
    this.clear();
    const glow = themeColor("--link-glow") === "1";
    const muted = themeColor("--muted") || "#8fa3b8";
    const seen = new Map<string, number>();
    links.forEach((link, i) => {
      const a = this.where(link.from);
      const b = this.where(link.to);
      if (!a || !b) return;
      const pair = [link.from, link.to].sort().join("|");
      const rank = seen.get(pair) ?? 0;
      seen.set(pair, rank + 1);
      const p = new Vector3(a.x, a.top + LIFT, a.z);
      const q = new Vector3(b.x, b.top + LIFT, b.z);
      const peak = Math.max(p.y, q.y) + 4 + p.distanceTo(q) * 0.5 + rank * 1.2;
      const curve = new QuadraticBezierCurve3(p, new Vector3((p.x + q.x) / 2, peak, (p.z + q.z) / 2), q);
      if (link.lost) this.addLost(curve, muted);
      else this.addLine(curve, link.colour, glow, i / Math.max(1, links.length));
    });
  }

  private keep<T extends { dispose: () => void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  private addLost(curve: QuadraticBezierCurve3, colour: string): void {
    const geometry = this.keep(new BufferGeometry().setFromPoints(curve.getPoints(STEPS)));
    const material = this.keep(new LineDashedMaterial({ color: new Color(colour), dashSize: DASH.dash, gapSize: DASH.gap, transparent: true, opacity: 0.7 }));
    const line = new Line(geometry, material);
    line.computeLineDistances();
    this.group.add(line);
  }

  private addLine(curve: QuadraticBezierCurve3, colour: string, glow: boolean, offset: number): void {
    const base = new Color(colour);
    if (!glow) base.multiplyScalar(0.7);
    const core = this.keep(new TubeGeometry(curve, STEPS, glow ? 0.07 : 0.04, 5, false));
    this.group.add(new Mesh(core, this.keep(new MeshBasicMaterial({ color: base }))));
    if (!glow) return;
    const halo = this.keep(new TubeGeometry(curve, STEPS, 0.2, 6, false));
    this.group.add(new Mesh(halo, this.keep(new MeshBasicMaterial({ color: base, transparent: true, opacity: 0.2, depthWrite: false }))));
    const ball = this.keep(new SphereGeometry(1, 12, 8));
    const dot = new Mesh(ball, this.keep(new MeshBasicMaterial({ color: 0xffffff })));
    dot.scale.setScalar(0.22);
    const glowBall = new Mesh(ball, this.keep(new MeshBasicMaterial({ color: base, transparent: true, opacity: 0.4, depthWrite: false })));
    glowBall.scale.setScalar(0.5);
    this.group.add(dot, glowBall);
    this.travelling.push({ curve, dot, halo: glowBall, offset });
  }

  /** Moves the light dots. With reduced motion they are hidden, and the arcs stay. */
  step(seconds: number, still: boolean): void {
    for (const t of this.travelling) {
      t.dot.visible = !still;
      t.halo.visible = !still;
      if (still) continue;
      const at = t.curve.getPoint((seconds * DOT_SPEED + t.offset) % 1);
      t.dot.position.copy(at);
      t.halo.position.copy(at);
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
