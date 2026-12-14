import { describe, expect, it } from "vitest";
import { hashSeed, makeRandom } from "../web/src/world/things/seed.js";
import {
  COMPRESS_FROM,
  FLOOR_HEIGHT,
  beaconOn,
  floorCount,
  isRusty,
  litShare,
  litWindowCount,
  towerHeight,
} from "../web/src/world/things/tower-math.js";

describe("tower maths", () => {
  it("gives one floor per level and never fewer than one", () => {
    expect(floorCount(0)).toBe(1);
    expect(floorCount(12)).toBe(12);
    expect(floorCount(12.9)).toBe(12);
  });

  it("grows with every floor, smoothly, and keeps level 30 and level 100 in a sensible height", () => {
    expect(towerHeight(10)).toBeCloseTo(10 * FLOOR_HEIGHT);
    let last = 0;
    for (let f = 1; f <= 100; f++) {
      expect(towerHeight(f)).toBeGreaterThan(last);
      last = towerHeight(f);
    }
    const step20 = towerHeight(COMPRESS_FROM) - towerHeight(COMPRESS_FROM - 1);
    const step21 = towerHeight(COMPRESS_FROM + 1) - towerHeight(COMPRESS_FROM);
    expect(step21).toBeLessThan(step20);
    expect(step20 - step21).toBeLessThan(0.05);
    expect(towerHeight(30)).toBeLessThan(15);
    expect(towerHeight(100)).toBeLessThan(16);
  });

  it("lights windows by the share of stage points, with a few lit while active and none when rusty", () => {
    expect(litShare(3, 6, false)).toBeCloseTo(0.5);
    expect(litShare(0, 6, false)).toBeGreaterThan(0);
    expect(litShare(0, 0, false)).toBeGreaterThan(0);
    expect(litShare(6, 6, true)).toBe(0);
    expect(litWindowCount(120, 0.5)).toBe(60);
    expect(litWindowCount(120, 0.01)).toBe(3);
    expect(litWindowCount(2, 0.5)).toBe(2);
    expect(litWindowCount(120, 0)).toBe(0);
  });

  it("is rusty after 7 idle days or with the rusty effect, and the beacon needs high momentum", () => {
    expect(isRusty(false, 6)).toBe(false);
    expect(isRusty(false, 7)).toBe(true);
    expect(isRusty(true, 0)).toBe(true);
    expect(beaconOn(80, false)).toBe(true);
    expect(beaconOn(80, true)).toBe(false);
    expect(beaconOn(20, false)).toBe(false);
  });
});

describe("seeded randomness", () => {
  it("repeats for the same seed and differs between ids", () => {
    const a = makeRandom(hashSeed("demo-shop"));
    const b = makeRandom(hashSeed("demo-shop"));
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(hashSeed("demo-shop")).not.toBe(hashSeed("night-bot"));
  });
});
