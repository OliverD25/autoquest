import { describe, expect, it } from "vitest";
import { castleHeight, flagCount, hasKeep, keepHeight, towerCount, towerHeight } from "../web/src/world/things/castle-math.js";
import { colouredCount, colouredSet, containerCount, containerSlot, deckCount, MAX_CONTAINERS, shipHeight } from "../web/src/world/things/ship-math.js";

describe("castle maths", () => {
  it("is a tent up to level 7 and a keep from level 8", () => {
    expect(hasKeep(7)).toBe(false);
    expect(hasKeep(8)).toBe(true);
    expect(keepHeight(20)).toBeGreaterThan(keepHeight(8));
  });

  it("adds one corner tower every 4 levels, up to four", () => {
    expect([1, 3, 4, 8, 12, 30].map(towerCount)).toEqual([1, 1, 2, 3, 4, 4]);
  });

  it("is a tent without towers at level 0", () => {
    expect(towerCount(0)).toBe(0);
    expect(hasKeep(0)).toBe(false);
    expect(castleHeight(0)).toBeGreaterThan(0.5);
  });

  it("gets taller with the level and compresses at level 30", () => {
    expect(towerHeight(12)).toBeGreaterThan(towerHeight(4));
    expect(castleHeight(30)).toBeGreaterThan(castleHeight(20));
    expect(castleHeight(30)).toBeLessThan(castleHeight(20) * 1.3);
    expect(castleHeight(30)).toBeLessThan(5);
  });

  it("flies flags for the stage points met, none when rusty or when nothing is met", () => {
    expect(flagCount(4, 2, 4, false)).toBe(2);
    expect(flagCount(4, 4, 4, false)).toBe(4);
    expect(flagCount(4, 1, 20, false)).toBe(1);
    expect(flagCount(4, 0, 4, false)).toBe(0);
    expect(flagCount(4, 4, 4, true)).toBe(0);
  });
});

describe("ship maths", () => {
  it("adds one bridge deck every 5 levels", () => {
    expect([1, 4, 5, 10, 15].map(deckCount)).toEqual([1, 1, 2, 3, 4]);
    expect(deckCount(0)).toBe(0);
    expect(containerCount(0)).toBe(0);
    expect(shipHeight(0, 0)).toBeGreaterThan(0.3);
  });

  it("adds containers with the level, two layers at most", () => {
    expect(containerCount(1)).toBe(0);
    expect(containerCount(6)).toBe(4);
    expect(containerCount(12)).toBe(8);
    expect(containerCount(30)).toBe(MAX_CONTAINERS);
  });

  it("starts the second layer only when the first is full", () => {
    expect(containerSlot(0)).toEqual({ layer: 0, column: 0, row: 0 });
    expect(containerSlot(7)).toEqual({ layer: 0, column: 3, row: 1 });
    expect(containerSlot(8)).toEqual({ layer: 1, column: 0, row: 0 });
  });

  it("keeps a sensible height at level 30", () => {
    expect(shipHeight(30, containerCount(30))).toBeLessThan(3);
    expect(shipHeight(30, containerCount(30))).toBeGreaterThanOrEqual(shipHeight(20, containerCount(20)));
  });

  it("colours the share of containers that matches the stage points, none when rusty", () => {
    expect(colouredCount(10, 5, 10, false)).toBe(5);
    expect(colouredCount(10, 10, 10, false)).toBe(10);
    expect(colouredCount(10, 0, 0, false)).toBe(1);
    expect(colouredCount(10, 5, 10, true)).toBe(0);
    expect(colouredCount(0, 5, 10, false)).toBe(0);
  });

  it("picks the same coloured containers for the same seed", () => {
    const a = colouredSet(12, 5, 42);
    expect(a.size).toBe(5);
    expect([...colouredSet(12, 5, 42)]).toEqual([...a]);
  });
});
