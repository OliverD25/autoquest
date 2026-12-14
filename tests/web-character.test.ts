import { describe, expect, it } from "vitest";
import { figureChoice } from "../web/src/character/choice.js";
import { cameraDistance } from "../web/src/character/framing.js";
import { DESIGNED_MAX, figureBoxes, PAL, plateBoxes, visualLevel } from "../web/src/character/figures.js";
import { nextUpgradeLevel, slotLabel, UPGRADE_NAMES, upgradeSlots } from "../web/src/character/upgrades.js";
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
    expect(DESIGNED_MAX).toBe(3);
    for (const kind of FIGURES) {
      expect(figureBoxes(kind, 4)).toEqual(figureBoxes(kind, 3));
      expect(figureBoxes(kind, 99)).toEqual(figureBoxes(kind, 3));
      expect(figureBoxes(kind, 0)).toEqual(figureBoxes(kind, 1));
    }
    expect([0, 1, 2, 3, 4, 25, NaN].map(visualLevel)).toEqual([1, 1, 2, 3, 3, 3, 1]);
  });

  it("uses only palette colours, hex colours with a positive size, and a plate of its own colours", () => {
    for (const kind of FIGURES) {
      for (const b of figureBoxes(kind, 3)) {
        expect(b.c).toMatch(/^#[0-9a-f]{6}$/);
        expect(b.w * b.d * b.h).toBeGreaterThan(0);
      }
      expect(Object.keys(PAL[kind]).length).toBeGreaterThan(6);
    }
    expect(plateBoxes("#111111", "#222222")[0]?.c).toBe("#111111");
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

  it("shows no more than the designed levels, whatever the player's level", () => {
    for (const kind of FIGURES) {
      expect(UPGRADE_NAMES[kind]).toHaveLength(DESIGNED_MAX);
      expect(upgradeSlots(kind, 25).filter((s) => s.state === "revealed")).toHaveLength(DESIGNED_MAX);
    }
    expect(upgradeSlots("engineer", 1).map((s) => s.state)).toEqual(["revealed", "next", "locked", "locked", "locked"]);
    expect(upgradeSlots("engineer", 0).map((s) => s.state)).toEqual(["next", "locked", "locked", "locked"]);
  });

  it("makes every fifth level wide and says so", () => {
    const slots = upgradeSlots("engineer", 3);
    expect(slots.map((s) => s.big)).toEqual([false, false, false, false, true, false, false]);
    expect(slotLabel(slots[4]!)).toBe("LVL 5 · BIG");
    expect(slotLabel(slots[0]!)).toBe("LVL 1");
  });

  it("says when the next upgrade comes", () => {
    expect([0, 1, 2, 3, 12].map(nextUpgradeLevel)).toEqual([1, 2, 3, 4, 4]);
  });
});

describe("which figure to show", () => {
  it("defaults to the engineer when the state has no character block", () => {
    expect(figureChoice(stateWith(undefined, 7))).toEqual({ figure: "engineer", level: 7, truth: 7 });
  });

  it("uses the chosen figure and the character level", () => {
    const state = stateWith({ figure: "robot", chosen: true, level: 9, lines: [] });
    expect(figureChoice(state)).toEqual({ figure: "robot", level: 9, truth: 9 });
  });

  it("lets only demo mode ask for another figure or level", () => {
    const state = stateWith({ figure: "robot", chosen: true, level: 9, lines: [] });
    expect(figureChoice(state, "?figure=explorer&flevel=2")).toEqual({ figure: "robot", level: 9, truth: 9 });
    expect(figureChoice(state, "?demo=1&figure=explorer&flevel=2")).toEqual({ figure: "explorer", level: 2, truth: 9 });
    expect(figureChoice(state, "?demo=1&figure=wizard&flevel=x").figure).toBe("robot");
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
