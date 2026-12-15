/// <reference types="vite/client" />
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Group } from "three";
import { changeCount } from "./helpers-extras.js";
import { EXTRA_LEVELS } from "../web/src/world/extras-levels.js";
import { ExtrasLayer, type ExtraHost } from "../web/src/world/extras-layer.js";
import { revealedLevel } from "../web/src/world/extras-store.js";
import type { ThingInput } from "../web/src/world/things/contract.js";
import { thingFor } from "../web/src/world/things/index.js";
import { attachExtras, buildExtra, ctxOf, EXTRAS, extrasOf, updateExtras } from "../web/src/world/things/secret/index.js";
import { extraBounds, primBounds } from "../web/src/world/things/secret/bounds.js";

const KINDS = ["tower", "tree", "rocket", "ship", "castle"];
const SLACK = 1.1;
const EPS = 1e-6;

function stubDom(): void {
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "#8899aa" }));
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
}

function input(level: number, extra: Partial<ThingInput> = {}): ThingInput {
  return { level, pointsMet: 3, pointsTotal: 6, momentum: 80, idleDays: 0, rusty: false, boss: null, colour: "#00ffcc", seed: 7, ...extra };
}

beforeEach(stubDom);

describe("every kind has its extras", () => {
  it("has eight extras for each of the five kinds", () => {
    expect(Object.keys(EXTRAS).sort()).toEqual([...KINDS].sort());
    for (const kind of KINDS) expect(extrasOf(kind)).toHaveLength(EXTRA_LEVELS.length);
    expect(KINDS.reduce((sum, kind) => sum + extrasOf(kind).length, 0)).toBe(40);
  });

  it("gives every extra a unique name", () => {
    const names = KINDS.flatMap((kind) => extrasOf(kind).map((e) => e.name));
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("an extra keeps the thing's footprint and height", () => {
  const levels = (from: number) => [...new Set([from, from + 1, from + 4, 30, 40, 50, 60])].filter((l) => l >= from).sort((a, b) => a - b);

  for (const kind of KINDS) {
    it(`stays inside the allowed room (${kind})`, () => {
      const thing = thingFor(kind);
      EXTRA_LEVELS.forEach((from, index) => {
        for (const level of levels(from)) {
          const object = thing.build(input(level));
          const ctx = ctxOf(object, level);
          expect(ctx, `a built ${kind} reports its size`).not.toBeNull();
          if (!ctx) continue;
          const prims = extrasOf(kind)[index]?.make(ctx) ?? [];
          expect(prims.length, `extra ${index} of ${kind} has parts`).toBeGreaterThan(0);
          const box = extraBounds(prims);
          const where = `${kind} extra ${index} at level ${level}`;
          const room = (ctx.width / 2) * SLACK + EPS;
          expect(Math.max(-box.x0, box.x1), `${where}: width`).toBeLessThanOrEqual(room);
          expect(Math.max(-box.z0, box.z1), `${where}: depth`).toBeLessThanOrEqual(room);
          expect(box.y0, `${where}: below the ground`).toBeGreaterThanOrEqual(-EPS);
          expect(box.y1, `${where}: height`).toBeLessThanOrEqual(ctx.height * SLACK + EPS);
        }
      });
    });

    it(`is big enough to see (${kind})`, () => {
      const thing = thingFor(kind);
      EXTRA_LEVELS.forEach((from, index) => {
        const object = thing.build(input(from));
        const ctx = ctxOf(object, from);
        const prims = extrasOf(kind)[index]?.make(ctx ?? ({} as never)) ?? [];
        const biggest = Math.max(...prims.map((p) => Math.max(...p.size)));
        expect(biggest, `${kind} extra ${index}: biggest part`).toBeGreaterThanOrEqual(0.1);
        const box = extraBounds(prims);
        expect(Math.max(box.x1 - box.x0, box.y1 - box.y0, box.z1 - box.z0), `${kind} extra ${index}: whole size`).toBeGreaterThanOrEqual(0.25);
      });
    });
  }

  it("counts a moving part's whole reach", () => {
    const orbit = primBounds({ shape: "ball", size: [0.2, 0.2, 0.2], pos: [0.5, 1, 0], tone: "amber", motion: { kind: "orbit", speed: 1 } });
    expect(orbit.x1).toBeCloseTo(0.6);
    expect(orbit.z1).toBeCloseTo(0.6);
    expect(orbit.x0).toBeCloseTo(-0.6);
  });
});

describe("drawing the extras", () => {
  it("adds only the extras up to a level and builds a dim version for an idle project", () => {
    for (const kind of KINDS) {
      const thing = thingFor(kind);
      const object = thing.build(input(30));
      const some = attachExtras(object, kind, 12, input(30));
      expect([...some.keys()]).toEqual([5, 10]);
      const idle = thing.build(input(30, { idleDays: 9 }));
      expect(attachExtras(idle, kind, 30, input(30, { idleDays: 9 })).size).toBe(6);
    }
  });

  it("draws no extras on a form with no body top (level 0)", () => {
    const object = thingFor("tower").build(input(0));
    expect(attachExtras(object, "tower", 50, input(0)).size).toBe(0);
  });

  it("moves its moving parts, and keeps them still under reduced motion", () => {
    const object = thingFor("tower").build(input(30));
    const ctx = ctxOf(object, 30);
    const group = ctx ? buildExtra("tower", 3, ctx, input(30)) : null;
    expect(group).not.toBeNull();
    if (!group) return;
    updateExtras([group], 5, true);
    const movers = group.userData.movers as Array<{ target: Group }>;
    expect(movers.length).toBeGreaterThan(0);
    expect(movers.every((m) => m.target.rotation.y === 0)).toBe(true);
    updateExtras([group], 5, false);
    expect(movers.some((m) => m.target.rotation.y !== 0)).toBe(true);
  });
});

function host(level: number, extra: Partial<ExtraHost> = {}): ExtraHost {
  const inp = input(level);
  return { id: "p1", name: "Demo", object: thingFor("tower").build(inp), kind: "tower", input: inp, growing: false, ...extra };
}

describe("the reveal", () => {
  it("shows pending extras one after another, tells once, and remembers them", () => {
    const told: unknown[][] = [];
    const layer = new ExtrasLayer({ kind: "normal" }, (c) => told.push(c));
    const h = host(12);
    layer.attach(h);
    expect(changeCount(h.object)).toBe(0);
    layer.step([h], 0, false, () => undefined);
    expect(changeCount(h.object)).toBe(1);
    expect(told).toHaveLength(1);
    expect(told[0]).toEqual([{ kind: "extra", projectId: "p1", name: "Demo" }]);
    expect(revealedLevel("p1")).toBe(5);
    layer.step([h], 0.5, false, () => undefined);
    expect(changeCount(h.object)).toBe(1);
    layer.step([h], 0.9, false, () => undefined);
    expect(changeCount(h.object)).toBe(2);
    expect(revealedLevel("p1")).toBe(10);
    layer.step([h], 1.8, false, () => undefined);
    expect(told).toHaveLength(1);
  });

  it("does not play again after a reload", () => {
    const first = new ExtrasLayer({ kind: "normal" }, () => undefined);
    const h = host(12);
    first.attach(h);
    first.step([h], 0, true, () => undefined);
    const told = vi.fn();
    const again = new ExtrasLayer({ kind: "normal" }, told);
    const fresh = host(12);
    again.attach(fresh);
    expect(changeCount(fresh.object)).toBe(2);
    again.step([fresh], 0, false, () => undefined);
    expect(told).not.toHaveBeenCalled();
  });

  it("lets every pending extra appear at once under reduced motion", () => {
    const layer = new ExtrasLayer({ kind: "normal" }, () => undefined);
    const h = host(30);
    layer.attach(h);
    layer.step([h], 0, true, () => undefined);
    expect(changeCount(h.object)).toBe(6);
  });

  it("waits while the thing is still growing from a level up", () => {
    const layer = new ExtrasLayer({ kind: "normal" }, () => undefined);
    const h = host(12, { growing: true });
    layer.attach(h);
    layer.step([h], 0, false, () => undefined);
    expect(changeCount(h.object)).toBe(0);
    h.growing = false;
    layer.step([h], 1, false, () => undefined);
    expect(changeCount(h.object)).toBe(1);
  });

  it("keeps a revealed extra when the thing is rebuilt after a level up", () => {
    const layer = new ExtrasLayer({ kind: "normal" }, () => undefined);
    const h = host(12);
    layer.attach(h);
    layer.step([h], 0, true, () => undefined);
    const rebuilt = host(16);
    layer.attach(rebuilt);
    expect(changeCount(rebuilt.object)).toBe(2);
    layer.step([rebuilt], 1, true, () => undefined);
    expect(changeCount(rebuilt.object)).toBe(3);
  });

  it("draws nothing in demo mode and leaves the browser's memory alone", () => {
    const layer = new ExtrasLayer({ kind: "off" }, () => undefined);
    const h = host(50);
    layer.attach(h);
    layer.step([h], 0, true, () => undefined);
    expect(changeCount(h.object)).toBe(0);
    expect(revealedLevel("p1")).toBe(0);
  });

  it("draws every allowed extra in the review path without the browser's memory", () => {
    const layer = new ExtrasLayer({ kind: "spoil", only: null }, () => undefined);
    const h = host(30);
    layer.attach(h);
    expect(changeCount(h.object)).toBe(6);
    layer.step([h], 0, false, () => undefined);
    expect(revealedLevel("p1")).toBe(0);
  });
});

describe("the secret stays in its folder", () => {
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
  }

  it("keeps extra names out of the docs, the readme and the project notes", () => {
    const texts = [...files("docs").filter((f) => f.endsWith(".md")), "README.md", "CLAUDE.md"].map((f) => readFileSync(f, "utf8").toLowerCase());
    const names = KINDS.flatMap((kind) => extrasOf(kind).map((e) => e.name));
    const leaked = names.filter((name) => texts.some((t) => t.includes(name) || t.includes(name.replace("-", " "))));
    expect(leaked.length, "names found outside the secret folder").toBe(0);
  });

  it("starts the secret folder's readme with a spoiler warning", () => {
    expect(readFileSync("web/src/world/things/secret/README.md", "utf8").trimStart().toUpperCase().startsWith("# SPOILER")).toBe(true);
  });
});
