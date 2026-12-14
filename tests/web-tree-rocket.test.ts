import { describe, expect, it } from "vitest";
import { launchTowerHeight, litLights, puffPhase, rocketHeight, stageCount } from "../web/src/world/things/rocket-math.js";
import { crownRadius, fruitCount, ringCount, ringRadius, swayOn, treeHeight, trunkHeight } from "../web/src/world/things/tree-math.js";
import { compressed, towerHeight } from "../web/src/world/things/tower-math.js";

describe("compressed", () => {
  it("is the identity up to level 20 and bends smoothly above it", () => {
    expect(compressed(12)).toBe(12);
    expect(compressed(20)).toBe(20);
    expect(compressed(30)).toBeLessThan(30);
    expect(compressed(30)).toBeGreaterThan(compressed(29));
    expect(towerHeight(30)).toBeCloseTo(0.5 * compressed(30));
  });
});

describe("tree maths", () => {
  it("never gets a shorter trunk and stays sensible at level 30", () => {
    let last = 0;
    for (let level = 1; level <= 100; level++) {
      expect(trunkHeight(level)).toBeGreaterThanOrEqual(last);
      last = trunkHeight(level);
    }
    expect(treeHeight(30)).toBeLessThan(9);
    expect(treeHeight(30)).toBeGreaterThan(treeHeight(20));
  });

  it("draws a sprout at level 0: no ring, a small height", () => {
    expect(ringCount(0)).toBe(0);
    expect(treeHeight(0)).toBeGreaterThan(0.5);
    expect(treeHeight(0)).toBeLessThan(treeHeight(1) * 1.5);
  });

  it("adds one ring every 4 levels, up to a cap", () => {
    expect([1, 3, 4, 7, 8, 12].map(ringCount)).toEqual([1, 1, 2, 2, 3, 4]);
    expect(ringCount(30)).toBe(8);
    expect(ringCount(200)).toBe(8);
  });

  it("widens the crown with the level but keeps it inside the slot", () => {
    expect(crownRadius(12)).toBeGreaterThan(crownRadius(2));
    expect(crownRadius(100)).toBeLessThan(1.5);
    expect(ringRadius(1, 3)).toBeLessThan(ringRadius(1, 1));
  });

  it("shows the points met as fruit, none when rusty, and sways only with high momentum", () => {
    expect(fruitCount(3, false)).toBe(3);
    expect(fruitCount(40, false)).toBe(12);
    expect(fruitCount(3, true)).toBe(0);
    expect(swayOn(80, false)).toBe(true);
    expect(swayOn(30, false)).toBe(false);
    expect(swayOn(80, true)).toBe(false);
  });
});

describe("rocket maths", () => {
  it("shows the bare pad with the first tower segment at level 0", () => {
    expect(stageCount(0)).toBe(0);
    expect(launchTowerHeight(0)).toBeGreaterThan(0);
    expect(launchTowerHeight(0)).toBeLessThan(launchTowerHeight(1));
    expect(rocketHeight(0)).toBe(0);
  });

  it("adds one stage every 4 levels", () => {
    expect([1, 3, 4, 8, 12].map(stageCount)).toEqual([1, 1, 2, 3, 4]);
  });

  it("compresses above level 20 so level 30 stays sensible", () => {
    expect(stageCount(30)).toBeLessThanOrEqual(8);
    expect(launchTowerHeight(30)).toBeLessThan(launchTowerHeight(20) * 1.4);
    expect(launchTowerHeight(30)).toBeGreaterThan(launchTowerHeight(20));
    expect(rocketHeight(30)).toBeLessThan(8);
  });

  it("lights the launch tower by the stage points met, and none when rusty", () => {
    expect(litLights(10, 5, 10, false)).toBe(5);
    expect(litLights(10, 10, 10, false)).toBe(10);
    expect(litLights(10, 0, 0, false)).toBe(1);
    expect(litLights(10, 5, 10, true)).toBe(0);
  });

  it("loops each steam puff between 0 and 1, spread over the loop", () => {
    for (const t of [0, 0.7, 5.3]) {
      for (let i = 0; i < 4; i++) {
        expect(puffPhase(t, i)).toBeGreaterThanOrEqual(0);
        expect(puffPhase(t, i)).toBeLessThan(1);
      }
    }
    expect(puffPhase(0, 1)).toBeCloseTo(0.25);
  });
});
