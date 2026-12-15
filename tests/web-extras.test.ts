/// <reference types="vite/client" />
import { beforeEach, describe, expect, it, vi } from "vitest";
import { describeChange, toastLines } from "../web/src/changes.js";
import { EXTRA_LEVELS, nextExtraLevel, nextExtraLine, pendingExtras, popScale, unlockedExtras } from "../web/src/world/extras-levels.js";
import { parseExtrasMode } from "../web/src/world/extras-mode.js";
import { markRevealed, revealedLevel } from "../web/src/world/extras-store.js";

function fakeStorage(): void {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  });
}

describe("extra levels", () => {
  it("has eight levels in rising order", () => {
    expect(EXTRA_LEVELS).toHaveLength(8);
    expect([...EXTRA_LEVELS]).toEqual([...EXTRA_LEVELS].sort((a, b) => a - b));
    expect(EXTRA_LEVELS[0]).toBe(5);
    expect(EXTRA_LEVELS[7]).toBe(50);
  });

  it("unlocks by level and leaves out what was already revealed", () => {
    expect(unlockedExtras(4)).toEqual([]);
    expect(unlockedExtras(12)).toEqual([5, 10]);
    expect(pendingExtras(12, 0)).toEqual([5, 10]);
    expect(pendingExtras(12, 5)).toEqual([10]);
    expect(pendingExtras(12, 10)).toEqual([]);
    expect(pendingExtras(99, 30)).toEqual([40, 50]);
  });

  it("finds the next extra above a level", () => {
    expect(nextExtraLevel(0)).toBe(5);
    expect(nextExtraLevel(5)).toBe(10);
    expect(nextExtraLevel(49)).toBe(50);
    expect(nextExtraLevel(50)).toBeNull();
  });

  it("writes the side card line without a name, and without the level in demo mode", () => {
    expect(nextExtraLine(7, false)).toBe("Next extra: ??? at level 10");
    expect(nextExtraLine(50, false)).toBe("Every extra found");
    expect(nextExtraLine(7, true)).toBe("Next extra: ???");
    expect(nextExtraLine(60, true)).toBe("Next extra: ???");
  });

  it("pops with an overshoot and settles at one", () => {
    expect(popScale(0)).toBeCloseTo(0);
    expect(popScale(1)).toBeCloseTo(1);
    expect(Math.max(...[0.5, 0.6, 0.7, 0.8].map(popScale))).toBeGreaterThan(1);
  });
});

describe("revealed levels in the browser", () => {
  beforeEach(fakeStorage);

  it("starts at zero, remembers per project and never goes down", () => {
    expect(revealedLevel("a")).toBe(0);
    markRevealed("a", 10);
    markRevealed("b", 5);
    markRevealed("a", 5);
    expect(revealedLevel("a")).toBe(10);
    expect(revealedLevel("b")).toBe(5);
  });

  it("survives broken stored data", () => {
    localStorage.setItem("autoquest.extras.revealed", "{not json");
    expect(revealedLevel("a")).toBe(0);
    markRevealed("a", 5);
    expect(revealedLevel("a")).toBe(5);
  });
});

describe("extras mode", () => {
  it("draws nothing in demo mode", () => {
    expect(parseExtrasMode("?demo=1")).toEqual({ kind: "off" });
  });

  it("is normal otherwise, and has no address that shows more", () => {
    expect(parseExtrasMode("")).toEqual({ kind: "normal" });
    expect(parseExtrasMode("?theme=minimal")).toEqual({ kind: "normal" });
    expect(parseExtrasMode("?spoil=1&kind=ship&tlevel=20")).toEqual({ kind: "normal" });
  });
});

describe("the toast line", () => {
  it("says only that a new extra appeared", () => {
    expect(describeChange({ kind: "extra", projectId: "p", name: "Demo shop" })).toBe("Demo shop: a new extra appeared");
    expect(toastLines([{ kind: "extra", projectId: "p", name: "A" }, { kind: "extra", projectId: "q", name: "B" }])).toEqual(["A: a new extra appeared", "B: a new extra appeared"]);
  });
});
