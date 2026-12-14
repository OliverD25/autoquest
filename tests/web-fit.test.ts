import { describe, expect, it } from "vitest";
import { fitScale, targetHeight } from "../web/src/world/fit.js";
import { FOOTPRINT } from "../web/src/world/layout.js";
import { castleHeight } from "../web/src/world/things/castle-math.js";
import { shipHeight, containerCount } from "../web/src/world/things/ship-math.js";
import { floorCount, towerHeight } from "../web/src/world/things/tower-math.js";
import { treeHeight } from "../web/src/world/things/tree-math.js";

/** Height on screen of each kind: what the thing builds (natural height) times the fit. */
const kinds: Record<string, { natural: (l: number) => number; width: (l: number) => number; share: number; widthShare: number }> = {
  tower: { natural: (l) => (l < 1 ? 0.85 : towerHeight(floorCount(l)) + 0.6), width: () => 2.2, share: 1, widthShare: 0.75 },
  tree: { natural: (l) => treeHeight(l) + 0.2, width: () => 2, share: 1, widthShare: 1 },
  castle: { natural: (l) => castleHeight(l) + 0.2, width: () => 3.1, share: 0.6, widthShare: 1 },
  ship: { natural: (l) => shipHeight(l, containerCount(l)), width: () => 2.9, share: 0.45, widthShare: 1 },
};
const shown = (kind: string, level: number) => {
  const k = kinds[kind];
  if (!k) throw new Error(kind);
  return k.natural(level) * fitScale(level, k.width(level), k.natural(level), k.share, k.widthShare).up;
};

describe("fitScale", () => {
  it("makes the width reach its share of the footprint, and never wider than the cap", () => {
    expect(2.2 * fitScale(5, 2.2, 3).across).toBeCloseTo(FOOTPRINT);
    expect(2.2 * fitScale(5, 2.2, 3, 1, 0.75).across).toBeCloseTo(FOOTPRINT * 0.75);
    expect(fitScale(1, 0.4, 1).across).toBeLessThanOrEqual(1.8);
    expect(2.9 * fitScale(5, 2.9, 2).across).toBeLessThanOrEqual(FOOTPRINT + 1e-9);
  });

  it("rises with the level for every kind, strictly from level 0 to 30", () => {
    for (const kind of Object.keys(kinds)) {
      let last = 0;
      for (let level = 0; level <= 30; level++) {
        const height = shown(kind, level);
        expect(height, `${kind} level ${level}`).toBeGreaterThan(last);
        last = height;
      }
    }
  });

  it("makes a level 18 thing at least 1.7 times as tall as a level 9 one", () => {
    for (const kind of Object.keys(kinds)) expect(shown(kind, 18) / shown(kind, 9), kind).toBeGreaterThanOrEqual(1.7);
  });

  it("gives things of the same level a comparable height, whatever the kind", () => {
    expect(shown("tree", 12)).toBeCloseTo(targetHeight(12), 5);
    expect(shown("ship", 12)).toBeLessThan(shown("tower", 12));
    expect(shown("ship", 12)).toBeGreaterThan(targetHeight(12) * 0.3);
  });

  it("keeps a visible minimum for levels 0 to 2, level 0 a little smaller than level 1", () => {
    expect(targetHeight(1)).toBeGreaterThanOrEqual(2);
    expect(targetHeight(0)).toBeLessThan(targetHeight(1));
    expect(targetHeight(0)).toBeGreaterThan(1.5);
  });

  it("keeps the tower narrower than its footprint and taller than wide from level 3 on", () => {
    const width = 2.2 * fitScale(5, 2.2, 3, 1, 0.75).across;
    expect(width).toBeLessThanOrEqual(FOOTPRINT);
    for (let level = 3; level <= 30; level++) expect(shown("tower", level)).toBeGreaterThan(width);
  });

  it("bends above level 20 so level 30 stays sensible", () => {
    expect(targetHeight(30)).toBeLessThan(targetHeight(20) * 1.4);
    expect(targetHeight(30)).toBeGreaterThan(targetHeight(20));
  });
});
