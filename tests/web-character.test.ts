import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { figureChoice } from "../web/src/character/choice.js";
import { cameraDistance, tileFraming } from "../web/src/character/framing.js";
import { APPROVED_MAX, DESIGNED_MAX, figureBoxes, PAL, plateBoxes, visualLevel } from "../web/src/character/figures.js";
import { hasNewUpgrade, parseRevealed, pendingLevels, readRevealed, REVEALED_KEY, shownLevel, stepMs, waitBefore, writeRevealed } from "../web/src/character/reveal.js";
import { isBigLevel, nextUpgradeLevel, nextUpgradeText, revealLine, slotLabel, UPGRADE_NAMES, upgradeName, upgradeSlots } from "../web/src/character/upgrades.js";
import { currentRoute, ROUTES } from "../web/src/router.js";
import type { GameState } from "../web/src/types.js";

const FIGURES = ["engineer", "netrunner", "explorer", "robot"] as const;

const stateWith = (character: GameState["character"], level = 12): GameState => ({ player: { level }, character }) as unknown as GameState;

describe("figure blocks", () => {
  it("every figure grows with each designed level, and has glowing parts at level 3", () => {
    for (const kind of FIGURES) {
      const counts = [1, 2, 3].map((l) => figureBoxes(kind, l).length);
      expect(counts[1], kind).toBeGreaterThan(counts[0] as number);
      expect(counts[2], kind).toBeGreaterThan(counts[1] as number);
      expect(figureBoxes(kind, 3).some((b) => b.g)).toBe(true);
    }
  });

  it("matches the approved block counts of the design", () => {
    const expected = { engineer: [18, 22, 27], netrunner: [17, 19, 23], explorer: [18, 22, 26], robot: [18, 22, 27] };
    for (const kind of FIGURES) expect([1, 2, 3].map((l) => figureBoxes(kind, l).length), kind).toEqual(expected[kind]);
  });

  it("draws nothing beyond the designed levels, and level 0 as level 1", () => {
    expect(DESIGNED_MAX).toBe(40);
    expect(APPROVED_MAX).toBe(3);
    for (const kind of FIGURES) {
      expect(figureBoxes(kind, 41)).toEqual(figureBoxes(kind, 40));
      expect(figureBoxes(kind, 99)).toEqual(figureBoxes(kind, 40));
      expect(figureBoxes(kind, 0)).toEqual(figureBoxes(kind, 1));
    }
    expect([0, 1, 2, 3, 4, 25, 40, 41, 99, NaN].map(visualLevel)).toEqual([1, 1, 2, 3, 4, 25, 40, 40, 40, 1]);
  });

  it("uses hex colours and a positive, finite size at every level, and a plate of its own colours", () => {
    for (const kind of FIGURES) {
      for (let level = 1; level <= DESIGNED_MAX; level++) {
        for (const b of figureBoxes(kind, level)) {
          expect(b.c, `${kind} ${level}`).toMatch(/^#[0-9a-f]{6}$/);
          for (const v of [b.x, b.y, b.z, b.w, b.d, b.h]) expect(Number.isFinite(v), `${kind} ${level}`).toBe(true);
          expect(Math.min(b.w, b.d, b.h), `${kind} ${level}`).toBeGreaterThan(0);
          if (b.o !== undefined) expect(b.o).toBeGreaterThan(0);
        }
      }
      expect(Object.keys(PAL[kind]).length).toBeGreaterThan(6);
    }
    expect(plateBoxes("#111111", "#222222")[0]?.c).toBe("#111111");
  });
});

describe("later levels", () => {
  const BIG_CHANGE = 6;

  it("exist for every figure, each one changing the blocks", () => {
    for (const kind of FIGURES) {
      for (let level = APPROVED_MAX + 1; level <= DESIGNED_MAX; level++) {
        expect(JSON.stringify(figureBoxes(kind, level)), `${kind} ${level}`).not.toBe(JSON.stringify(figureBoxes(kind, level - 1)));
      }
    }
  });

  it("make every fifth level a big change", () => {
    const key = (b: { x: number; y: number; z: number; w: number; d: number; h: number; c: string }) => `${b.x},${b.y},${b.z},${b.w},${b.d},${b.h},${b.c}`;
    for (const kind of FIGURES) {
      for (let level = 5; level <= DESIGNED_MAX; level += 5) {
        const before = new Set(figureBoxes(kind, level - 1).map(key));
        const after = new Set(figureBoxes(kind, level).map(key));
        const changed = [...after].filter((k) => !before.has(k)).length + [...before].filter((k) => !after.has(k)).length;
        expect(changed, `${kind} ${level}`).toBeGreaterThanOrEqual(BIG_CHANGE);
      }
    }
  });

  it("have a short name each, different within a figure", () => {
    for (const kind of FIGURES) {
      const names = Array.from({ length: DESIGNED_MAX }, (_, i) => upgradeName(kind, i + 1));
      expect(new Set(names).size, kind).toBe(DESIGNED_MAX);
      for (const name of names.slice(APPROVED_MAX)) {
        const words = name.trim().split(/\s+/).length;
        expect(words, `${kind}: a name of ${words} words`).toBeGreaterThanOrEqual(2);
        expect(words, `${kind}: a name of ${words} words`).toBeLessThanOrEqual(4);
      }
    }
  });

  it("frame a tile so the figure stays inside, however big it grows", () => {
    for (const kind of FIGURES) {
      const small = tileFraming(figureBoxes(kind, 3));
      const big = tileFraming(figureBoxes(kind, DESIGNED_MAX));
      expect(big.distance).toBeGreaterThanOrEqual(small.distance);
      expect(big.centre.every(Number.isFinite)).toBe(true);
    }
  });

  it("are named nowhere in the docs or the README", () => {
    const files: string[] = ["README.md"];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else files.push(path);
      }
    };
    walk("docs");
    const text = files.map((f) => readFileSync(f, "utf8").toLowerCase()).join("\n");
    for (const kind of FIGURES) {
      for (let level = APPROVED_MAX + 1; level <= DESIGNED_MAX; level++) {
        const name = upgradeName(kind, level).toLowerCase();
        expect(text.includes(name), `the name of ${kind} level ${level} appears in docs/ or README.md`).toBe(false);
      }
    }
  });
});

describe("upgrade slots", () => {
  it("reveals the approved names, then one next slot and three locked ones", () => {
    const slots = upgradeSlots("engineer", 3);
    expect(slots.map((s) => s.state)).toEqual(["revealed", "revealed", "revealed", "next", "locked", "locked", "locked"]);
    expect(slots.filter((s) => s.state === "revealed").map((s) => s.name)).toEqual(["Hard hat", "Wrench", "Tool belt"]);
    expect(slots.map((s) => s.level)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("gives no name to a slot that is not revealed", () => {
    for (const level of [0, 1, 3, 25]) {
      for (const s of upgradeSlots("robot", level)) if (s.state !== "revealed") expect(s.name).toBeUndefined();
    }
  });

  it("keeps the last three revealed levels, then the next one and three locked ones", () => {
    for (const kind of FIGURES) expect(UPGRADE_NAMES[kind]).toHaveLength(APPROVED_MAX);
    const slots = upgradeSlots("engineer", 25);
    expect(slots.map((s) => s.level)).toEqual([23, 24, 25, 26, 27, 28, 29]);
    expect(slots.map((s) => s.state)).toEqual(["revealed", "revealed", "revealed", "next", "locked", "locked", "locked"]);
    expect(slots.map((s) => s.big)).toEqual([false, false, true, false, false, false, false]);
    expect(slots[2]?.name).toBe(upgradeName("engineer", 25));
    expect(upgradeSlots("engineer", 1).map((s) => s.state)).toEqual(["revealed", "next", "locked", "locked", "locked"]);
    expect(upgradeSlots("engineer", 0).map((s) => s.state)).toEqual(["next", "locked", "locked", "locked"]);
  });

  it("stops at the last level that exists", () => {
    expect(upgradeSlots("robot", 38).map((s) => s.level)).toEqual([36, 37, 38, 39, 40]);
    expect(upgradeSlots("robot", 40).map((s) => s.state)).toEqual(["revealed", "revealed", "revealed"]);
    expect(upgradeSlots("robot", 55).map((s) => s.level)).toEqual([38, 39, 40]);
  });

  it("makes every fifth level wide and says so", () => {
    const slots = upgradeSlots("engineer", 3);
    expect(slots.map((s) => s.big)).toEqual([false, false, false, false, true, false, false]);
    expect(slotLabel(slots[4]!)).toBe("LVL 5 · BIG");
    expect(slotLabel(slots[0]!)).toBe("LVL 1");
  });

  it("says when the next upgrade comes, and when there is none", () => {
    expect([0, 1, 2, 3, 12, 25, 39, 40, 41].map(nextUpgradeLevel)).toEqual([1, 2, 3, 4, 13, 26, 40, null, null]);
    expect(nextUpgradeText(25)).toBe("Next upgrade at level 26. Nobody tells you what it is. Every fifth level changes the whole figure.");
    expect(nextUpgradeText(40)).toBe("You have every upgrade that exists today. More will come.");
    expect(revealLine("explorer", 2)).toBe("LVL 2 · Backpack");
  });
});

describe("what this browser has revealed", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
  };

  it("starts after the approved levels and reads only sane numbers", () => {
    expect([null, "", "abc", "-4", "7", "7.9", "99"].map(parseRevealed)).toEqual([3, 3, 3, 0, 7, 7, 40]);
    expect(readRevealed(memory())).toBe(3);
    expect(readRevealed(null)).toBe(3);
  });

  it("only goes up when saved", () => {
    const store = memory();
    expect(writeRevealed(10, store)).toBe(10);
    expect(writeRevealed(6, store)).toBe(10);
    expect(store.data.get(REVEALED_KEY)).toBe("10");
    expect(writeRevealed(80, store)).toBe(40);
  });

  it("shows no more than was revealed, and plays the rest in order", () => {
    expect(shownLevel(25, 3)).toBe(3);
    expect(shownLevel(2, 3)).toBe(2);
    expect(shownLevel(60, 40)).toBe(40);
    expect(pendingLevels(25, 3)).toEqual(Array.from({ length: 22 }, (_, i) => i + 4));
    expect(pendingLevels(60, 38)).toEqual([39, 40]);
    expect(pendingLevels(3, 3)).toEqual([]);
    expect([hasNewUpgrade(25, 3), hasNewUpgrade(25, 25), hasNewUpgrade(60, 40)]).toEqual([true, false, false]);
  });

  it("gives a big level twice the time and a short pause before it", () => {
    expect(stepMs(4)).toBe(900);
    expect(stepMs(5)).toBe(1800);
    expect(waitBefore(4)).toBe(0);
    expect(waitBefore(10)).toBeGreaterThan(0);
    expect([5, 10, 40, 41].map(isBigLevel)).toEqual([true, true, true, false]);
  });
});

describe("which figure to show", () => {
  it("defaults to the engineer when the state has no character block", () => {
    expect(figureChoice(stateWith(undefined, 7))).toEqual({ figure: "engineer", level: 7, truth: 7, mode: "live" });
  });

  it("uses the chosen figure and the character level", () => {
    const state = stateWith({ figure: "robot", chosen: true, level: 9, lines: [] });
    expect(figureChoice(state)).toEqual({ figure: "robot", level: 9, truth: 9, mode: "live" });
  });

  it("lets only demo mode ask for another figure or level", () => {
    const state = stateWith({ figure: "robot", chosen: true, level: 9, lines: [] });
    expect(figureChoice(state, "?figure=explorer&flevel=2")).toEqual({ figure: "robot", level: 9, truth: 9, mode: "live" });
    expect(figureChoice(state, "?demo=1&figure=explorer&flevel=2")).toEqual({ figure: "explorer", level: 2, truth: 9, mode: "demo" });
    expect(figureChoice(state, "?demo=1&figure=wizard&flevel=x").figure).toBe("robot");
  });

  it("never shows the demo past the approved levels", () => {
    const state = stateWith({ figure: "robot", chosen: true, level: 25, lines: [] });
    expect(figureChoice(state, "?demo=1").level).toBe(3);
    expect(figureChoice(state, "?demo=1&flevel=30").level).toBe(3);
    expect(figureChoice(state, "?demo=1&flevel=2").level).toBe(2);
  });

  it("draws any level for agents only on the dev server", () => {
    const state = stateWith({ figure: "robot", chosen: true, level: 9, lines: [] });
    expect(figureChoice(state, "?spoil=1&figure=explorer&flevel=30", true)).toEqual({ figure: "explorer", level: 30, truth: 9, mode: "spoil" });
    expect(figureChoice(state, "?spoil=1&figure=explorer&flevel=30", false)).toEqual({ figure: "robot", level: 9, truth: 9, mode: "live" });
    expect(figureChoice(state, "?spoil=1&demo=1&flevel=30", false).level).toBe(3);
  });
});

describe("framing and address", () => {
  it("moves the camera back on a narrow stage so the figure still fits", () => {
    expect(cameraDistance(0.5)).toBeGreaterThan(cameraDistance(1));
    expect(cameraDistance(2)).toBeLessThanOrEqual(cameraDistance(1));
    expect(cameraDistance(0)).toBe(cameraDistance(1));
  });

  it("has a Character route after Session", () => {
    expect(ROUTES.map((r) => r.label)).toEqual(["Main", "World", "Session", "Character"]);
    expect(currentRoute("#/character")).toBe("character");
    expect(currentRoute("#/session")).toBe("session");
  });
});
