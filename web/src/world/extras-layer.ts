import type { Group, Object3D } from "three";
import type { Change } from "../changes.js";
import { EXTRA_LEVELS, pendingExtras, popScale, REVEAL_SECONDS } from "./extras-levels.js";
import type { ExtrasMode } from "./extras-mode.js";
import { markRevealed, revealedLevel } from "./extras-store.js";
import type { ThingInput } from "./things/contract.js";
import { attachExtras, buildExtra, ctxOf, updateExtras } from "./things/secret/index.js";


/** What the layer needs to know about a project's thing in the scene. */
export type ExtraHost = { id: string; name: string; object: Object3D; kind: string; input: ThingInput; growing: boolean };

type Pop = { level: number; group: Group; start: number };
type Slot = { groups: Map<number, Group>; pending: number[]; pop: Pop | null; announced: boolean };

/**
 * Draws the extras of each thing and reveals new ones. In normal mode the browser remembers the highest level it has shown per project;
 * extras above it appear one after another once the world is on screen. Demo mode draws none. The dev-only spoil mode draws all.
 */
export class ExtrasLayer {
  private readonly shown = new Map<string, number>();
  private readonly slots = new Map<string, Slot>();

  constructor(
    private readonly mode: ExtrasMode,
    private readonly announce: (changes: Change[]) => void,
  ) {}

  /** Call after a thing was built or rebuilt. */
  attach(host: ExtraHost): void {
    this.slots.delete(host.id);
    if (this.mode.kind === "off") return;
    const level = host.input.level;
    if (this.mode.kind === "spoil") {
      this.slots.set(host.id, { groups: attachExtras(host.object, host.kind, level, host.input), pending: [], pop: null, announced: false });
      return;
    }
    const shown = this.shown.get(host.id) ?? revealedLevel(host.id);
    this.shown.set(host.id, shown);
    const groups = attachExtras(host.object, host.kind, Math.min(shown, level), host.input);
    this.slots.set(host.id, { groups, pending: pendingExtras(level, shown), pop: null, announced: false });
  }

  forget(id: string): void {
    this.slots.delete(id);
    this.shown.delete(id);
  }

  /** Moves the moving parts and plays the reveals. `glow` starts the glow tween of a thing, as after a level up. */
  step(hosts: Iterable<ExtraHost>, seconds: number, still: boolean, glow: (id: string) => void): void {
    const lines: Change[] = [];
    for (const host of hosts) {
      const slot = this.slots.get(host.id);
      if (!slot || this.mode.kind !== "normal") continue;
      if (slot.pop) {
        const k = (seconds - slot.pop.start) / REVEAL_SECONDS;
        slot.pop.group.scale.setScalar(Math.max(0.001, popScale(k)));
        if (k >= 1) {
          slot.pop.group.scale.setScalar(1);
          slot.pop = null;
        }
      }
      while (!slot.pop && !host.growing && slot.pending.length > 0) {
        const level = slot.pending.shift() ?? 0;
        this.reveal(host, slot, level, seconds, still);
        if (!slot.announced) lines.push({ kind: "extra", projectId: host.id, name: host.name });
        slot.announced = true;
        if (!still) glow(host.id);
      }
      if (slot.pending.length === 0 && !slot.pop) slot.announced = false;
    }
    if (lines.length > 0) this.announce(lines);
    updateExtras([...this.slots.values()].flatMap((s) => [...s.groups.values()]), seconds, still);
  }

  private reveal(host: ExtraHost, slot: Slot, level: number, seconds: number, still: boolean): void {
    markRevealed(host.id, level);
    this.shown.set(host.id, Math.max(this.shown.get(host.id) ?? 0, level));
    const ctx = ctxOf(host.object, host.input.level);
    const group = ctx ? buildExtra(host.kind, EXTRA_LEVELS.indexOf(level as (typeof EXTRA_LEVELS)[number]), ctx, host.input) : null;
    if (!group) return;
    host.object.add(group);
    slot.groups.set(level, group);
    if (still) return;
    group.scale.setScalar(0.001);
    slot.pop = { level, group, start: seconds };
  }
}

