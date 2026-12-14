import { describe, expect, it } from "vitest";
import { fitScale, targetHeight } from "../web/src/world/fit.js";
import { FOOTPRINT } from "../web/src/world/layout.js";
import { castleHeight } from "../web/src/world/things/castle-math.js";
import { treeHeight } from "../web/src/world/things/tree-math.js";

describe("fitScale", () => {
  it("makes the width reach the footprint, and never lets a thing grow wider than the cap", () => {
    expect(2.2 * fitScale(5, 2.2, 3).across).toBeCloseTo(FOOTPRINT);
    expect(fitScale(1, 0.4, 1).across).toBeLessThanOrEqual(1.8);
    expect(2.9 * fitScale(5, 2.9, 2).across).toBeLessThanOrEqual(FOOTPRINT + 1e-9);
  });

  it("gives things of the same level a comparable height, whatever the kind", () => {
    const tree = treeHeight(5) * fitScale(5, 1.4, treeHeight(5)).up;
    const castle = castleHeight(5) * fitScale(5, 3.1, castleHeight(5), 0.7).up;
    expect(Math.abs(tree - targetHeight(5))).toBeLessThan(1);
    expect(castle).toBeGreaterThan(targetHeight(5) * 0.4);
    expect(castle).toBeLessThanOrEqual(targetHeight(5));
  });

  it("keeps a level 1 thing clearly visible and a level 0 form a little smaller", () => {
    expect(targetHeight(1)).toBeGreaterThanOrEqual(2);
    expect(targetHeight(0)).toBeLessThan(targetHeight(1));
    expect(targetHeight(0)).toBeGreaterThan(1.5);
  });

  it("keeps level 30 sensible", () => {
    expect(targetHeight(30)).toBeLessThan(targetHeight(20) * 1.3);
  });
});
