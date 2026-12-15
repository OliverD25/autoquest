/// <reference types="vite/client" />
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Group } from "three";
import { changeCount } from "./helpers-extras.js";
import { ExtrasLayer, type ExtraHost } from "../web/src/world/extras-layer.js";
import { revealedLevel } from "../web/src/world/extras-store.js";
import type { ThingInput } from "../web/src/world/things/contract.js";
import { thingFor } from "../web/src/world/things/index.js";
import { attachExtras, buildExtra, ctxOf, updateExtras } from "../web/src/world/things/extras.js";
import { enlargeFactor, evalEx, extraParts, rawParts } from "../web/src/world/things/extra-eval.js";
import { clearLooks } from "../web/src/looks/store.js";
import { installMadeUpLooks, madeUpRecords } from "./helpers-looks.js";

const KINDS = ["tower", "tree", "rocket", "ship", "castle"];

function stubDom(): void {
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "#8899aa" }));
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
}

function input(level: number, extra: Partial<ThingInput> = {}): ThingInput {
  return { level, pointsMet: 3, pointsTotal: 6, momentum: 80, idleDays: 0, rusty: false, boss: null, colour: "#00ffcc", seed: 7, ...extra };
}

beforeEach(() => {
  stubDom();
  installMadeUpLooks();
});

describe("sealed extra numbers", () => {
  const ctx = { level: 12, width: 2, height: 6, top: 4, half: 1 };

  it("read the thing they join and the public growth math", () => {
    expect(evalEx(3, ctx)).toBe(3);
    expect(evalEx("top", ctx)).toBe(4);
    expect(evalEx(["+", "top", ["*", "half", 0.5]], ctx)).toBe(4.5);
    expect(evalEx(["max", 1, ["ceiling", "height"]], ctx)).toBeCloseTo(6.48);
    expect(evalEx(["tree.ringCount", "level"], ctx)).toBe(4);
    expect(() => evalEx("secret", ctx)).toThrow(/unknown field/);
    expect(() => evalEx(["eval", 1], ctx)).toThrow(/unknown operation/);
  });

  it("leave out a part whose condition is not met, and enlarge sizes unless the extra is plain", () => {
    const record = madeUpRecords()["extra:tower:5"] as Parameters<typeof rawParts>[0];
    expect(rawParts(record, ctx)).toHaveLength(2);
    expect(rawParts(record, { ...ctx, level: 61 })).toHaveLength(3);
    const tall = { ...ctx, height: 14 };
    expect(extraParts(record, tall)[0]?.size[0]).toBeCloseTo(0.2 * enlargeFactor(14));
    expect(extraParts({ ...record, plain: true }, tall)[0]?.size[0]).toBe(0.2);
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

  it("draws no extra the page has no record of", () => {
    clearLooks();
    const object = thingFor("tower").build(input(30));
    expect(attachExtras(object, "tower", 30, input(30)).size).toBe(0);
  });

  it("draws no extras on a form with no body top (level 0)", () => {
    const object = thingFor("tower").build(input(0));
    expect(attachExtras(object, "tower", 50, input(0)).size).toBe(0);
  });

  it("moves its moving parts, and keeps them still under reduced motion", () => {
    const object = thingFor("tower").build(input(30));
    const ctx = ctxOf(object, 30);
    const group = ctx ? buildExtra("tower", 20, ctx, input(30)) : null;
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
});
