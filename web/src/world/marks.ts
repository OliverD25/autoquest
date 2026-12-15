import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, Vector3, type Object3D } from "three";
import { themeColor } from "../theme.js";

/** How tall the beacon rises above the top of the thing, in world units. */
export const BEACON_HEIGHT = 7;
const PULSE_SECONDS = 2.4;

export type MarkInput = { priority: boolean; deskClear: boolean };
export type MarkHost = { holder: Object3D; height: number };
export type MarkKind = "beacon" | "flag";

/** Which marks a project gets: a beacon for the priority mark, a flag for a clean desk. */
export function marksOf(project: MarkInput): MarkKind[] {
  return [...(project.priority ? (["beacon"] as const) : []), ...(project.deskClear ? (["flag"] as const) : [])];
}

/** Pulse factor 0..1 for a time in seconds; still (reduced motion) is a fixed middle value. */
export function pulse(seconds: number, still: boolean): number {
  return still ? 0.6 : 0.5 + 0.5 * Math.sin((seconds / PULSE_SECONDS) * Math.PI * 2);
}

/**
 * The priority beacon and the clean desk flag over the things in the world. In the glowing look (--mark-glow 1) the beacon is a
 * thin light column that pulses gently; in the plain look it is a thin line. Nothing here is clickable: the scene picks only its
 * own proxies, and the labels are HTML above the canvas. It owns its geometry and materials and frees them in dispose().
 */
export class MarksLayer {
  readonly group = new Group();
  private owned: Array<{ dispose: () => void }> = [];
  private pulsing: Array<{ material: MeshBasicMaterial; low: number; high: number }> = [];

  set(projects: ReadonlyMap<string, MarkInput>, placed: ReadonlyMap<string, MarkHost>): void {
    this.clear();
    const glow = themeColor("--mark-glow") === "1";
    const accent = new Color(themeColor("--accent"));
    const leaf = new Color(themeColor("--leaf"));
    for (const [id, project] of projects) {
      const host = placed.get(id);
      if (!host) continue;
      const top = host.holder.position.clone().setY(host.height + 0.15);
      for (const kind of marksOf(project)) {
        if (kind === "beacon") this.addBeacon(top, accent, glow);
        else this.addFlag(top, leaf);
      }
    }
  }

  private keep<T extends { dispose: () => void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  private addBeacon(top: Vector3, colour: Color, glow: boolean): void {
    if (!glow) {
      const geometry = this.keep(new BufferGeometry().setFromPoints([top, top.clone().setY(top.y + BEACON_HEIGHT)]));
      this.group.add(new Line(geometry, this.keep(new LineBasicMaterial({ color: colour }))));
      return;
    }
    for (const [radius, low, high] of [[0.06, 0.55, 0.95], [0.24, 0.08, 0.26]] as const) {
      const material = this.keep(new MeshBasicMaterial({ color: colour, transparent: true, opacity: high, depthWrite: false }));
      const beam = new Mesh(this.keep(new CylinderGeometry(radius, radius, BEACON_HEIGHT, 12, 1, true)), material);
      beam.position.set(top.x, top.y + BEACON_HEIGHT / 2, top.z);
      this.group.add(beam);
      this.pulsing.push({ material, low, high });
    }
  }

  private addFlag(top: Vector3, colour: Color): void {
    const material = this.keep(new MeshBasicMaterial({ color: colour, side: DoubleSide }));
    const pole = new Mesh(this.keep(new BoxGeometry(0.05, 1, 0.05)), material);
    pole.position.set(top.x + 0.45, top.y + 0.5, top.z + 0.45);
    const cloth = new Mesh(this.keep(new BoxGeometry(0.5, 0.3, 0.02)), material);
    cloth.position.set(top.x + 0.72, top.y + 0.84, top.z + 0.45);
    this.group.add(pole, cloth);
  }

  step(seconds: number, still: boolean): void {
    const k = pulse(seconds, still);
    for (const p of this.pulsing) p.material.opacity = p.low + (p.high - p.low) * k;
  }

  private clear(): void {
    this.group.clear();
    this.pulsing = [];
    for (const thing of this.owned) thing.dispose();
    this.owned = [];
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
