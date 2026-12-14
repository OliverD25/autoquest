import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { figureChoice } from "../web/src/character/choice.js";
import { plateBoxes } from "../web/src/character/figures.js";
import { assignSpots, FIGURE_BASE, itemBoxes, itemName, levelForTier, MAX_TIER, placedItems, SPOT_SIZE, SPOTS, tierForLevel, TIER_LEVELS } from "../web/src/character/items.js";
import { itemRows } from "../web/src/character/items-panel.js";
import { earnedTiers, hasNewItem, ITEMS_KEY, parseItems, pendingItems, readItems, writeItems } from "../web/src/character/items-state.js";
import { DESIGNED_LINES, itemTiers } from "../web/src/character/secret/items/index.js";
import type { GameState } from "../web/src/types.js";

const LINES = [...DESIGNED_LINES, "other"];
const EPS = 1e-6;
const MAX_HEIGHT = 3.4;

function fakeStore(): Pick<Storage, "getItem" | "setItem"> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe("item lines", () => {
  it("has six designed lines and a default one, each with eight tiers", () => {
    expect(DESIGNED_LINES.sort()).toEqual(["build", "health", "life", "plan", "ship", "tend"]);
    for (const line of LINES) expect(itemTiers(line), line).toHaveLength(8);
    expect(MAX_TIER).toBe(8);
  });

  it("uses the default line for any other group id", () => {
    expect(itemTiers("money")).toBe(itemTiers("other"));
    expect(itemTiers("constructor")).toBe(itemTiers("other"));
    expect(itemTiers("build")).not.toBe(itemTiers("other"));
  });

  it("gives every tier a short name, different within its line", () => {
    for (const line of LINES) {
      const names = itemTiers(line).map((t) => t.name);
      expect(new Set(names).size, line).toBe(8);
      for (const name of names) {
        const words = name.trim().split(/\s+/).length;
        expect(words, `${line}: ${words} words`).toBeGreaterThanOrEqual(2);
        expect(words, `${line}: ${words} words`).toBeLessThanOrEqual(4);
      }
    }
  });

  it("grows: a later tier has more blocks than the first, and the last has the most glow", () => {
    for (const line of LINES) {
      const tiers = itemTiers(line);
      expect(tiers[7]!.boxes.length, line).toBeGreaterThan(tiers[0]!.boxes.length * 2);
      const glow = (i: number) => tiers[i]!.boxes.filter((b) => b.g).length;
      expect(glow(7), line).toBeGreaterThan(glow(0));
    }
  });

  it("has blocks with a finite position, a positive size and a hex colour, inside its cell", () => {
    for (const line of LINES) {
      itemTiers(line).forEach((tier, i) => {
        for (const b of tier.boxes) {
          const label = `${line} tier ${i + 1}`;
          expect(b.c, label).toMatch(/^#[0-9a-f]{6}$/);
          for (const v of [b.x, b.y, b.z, b.w, b.d, b.h]) expect(Number.isFinite(v), label).toBe(true);
          expect(Math.min(b.w, b.d, b.h), label).toBeGreaterThan(0);
          expect(b.x, label).toBeGreaterThanOrEqual(-EPS);
          expect(b.y, label).toBeGreaterThanOrEqual(-EPS);
          expect(b.z, label).toBeGreaterThanOrEqual(-EPS);
          expect(b.x + b.w, label).toBeLessThanOrEqual(SPOT_SIZE + EPS);
          expect(b.y + b.d, label).toBeLessThanOrEqual(SPOT_SIZE + EPS);
          expect(b.z + b.h, label).toBeLessThanOrEqual(MAX_HEIGHT);
          if (b.o !== undefined) expect(b.o, label).toBeGreaterThan(0);
        }
      });
    }
  });
});

describe("item spots", () => {
  const overlap = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x < b.x + SPOT_SIZE && b.x < a.x + SPOT_SIZE && a.y < b.y + SPOT_SIZE && b.y < a.y + SPOT_SIZE;

  it("do not overlap each other", () => {
    SPOTS.forEach((a, i) => SPOTS.forEach((b, j) => i < j && expect(overlap(a, b), `${i} and ${j}`).toBe(false)));
  });

  it("stay out of the base area of the figure and on the plate", () => {
    const plate = plateBoxes("#111111", "#222222")[0]!;
    for (const s of SPOTS) {
      const out = s.x + SPOT_SIZE <= FIGURE_BASE.x0 || s.x >= FIGURE_BASE.x1 || s.y + SPOT_SIZE <= FIGURE_BASE.y0 || s.y >= FIGURE_BASE.y1;
      expect(out, `${s.x},${s.y}`).toBe(true);
      expect(s.x).toBeGreaterThanOrEqual(plate.x);
      expect(s.y).toBeGreaterThanOrEqual(plate.y);
      expect(s.x + SPOT_SIZE).toBeLessThanOrEqual(plate.x + plate.w);
      expect(s.y + SPOT_SIZE).toBeLessThanOrEqual(plate.y + plate.d);
    }
  });

  it("keep a designed line on its own spot and give another id the next free one", () => {
    const all = assignSpots(["build", "ship", "plan", "tend", "health", "life"]);
    expect([...all.values()].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    const swapped = assignSpots(["build", "ship", "plan", "tend", "money", "work"]);
    expect(swapped.get("build")).toBe(all.get("build"));
    expect(new Set(swapped.values()).size).toBe(6);
    expect(assignSpots(["a", "b", "c", "d", "e", "f", "g"]).has("g")).toBe(false);
  });

  it("put the blocks of an item inside its own cell", () => {
    for (const [i, s] of SPOTS.entries()) {
      for (const b of itemBoxes("build", 8, i)) {
        expect(b.x).toBeGreaterThanOrEqual(s.x - EPS);
        expect(b.x + b.w).toBeLessThanOrEqual(s.x + SPOT_SIZE + EPS);
        expect(b.y).toBeGreaterThanOrEqual(s.y - EPS);
        expect(b.y + b.d).toBeLessThanOrEqual(s.y + SPOT_SIZE + EPS);
      }
    }
  });

  it("draw one item per line, only for a revealed tier", () => {
    const lines = [{ id: "build" }, { id: "ship" }, { id: "plan" }];
    expect(placedItems(lines, {})).toEqual([]);
    const one = placedItems(lines, { build: 3 });
    expect(one).toEqual(itemBoxes("build", 3, 0));
    expect(placedItems(lines, { build: 3, ship: 1 }).length).toBe(one.length + itemBoxes("ship", 1, 1).length);
  });
});

describe("tiers and levels", () => {
  it("turn a line level into a tier", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 8, 9, 11, 12, 15, 16, 19, 20, 21, 99, -3, NaN].map(tierForLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 8, 0, 0]);
  });

  it("know the level of each tier", () => {
    expect(TIER_LEVELS).toEqual([1, 2, 4, 6, 9, 12, 16, 20]);
    expect(levelForTier(1)).toBe(1);
    expect(levelForTier(8)).toBe(20);
    expect(levelForTier(9)).toBeNull();
    expect(itemName("build", 1)).not.toBe("");
    expect(itemName("build", 9)).toBe("");
  });
});

describe("revealed tiers", () => {
  const lines = [
    { id: "build", name: "Build", level: 6 },
    { id: "ship", name: "Ship", level: 1 },
    { id: "plan", name: "Plan", level: 0 },
  ];

  it("starts with nothing revealed, and reads bad storage as nothing", () => {
    const store = fakeStore();
    expect(readItems(store)).toEqual({});
    store.data.set(ITEMS_KEY, "not json");
    expect(readItems(store)).toEqual({});
    expect(parseItems("[1,2]")).toEqual({});
    expect(parseItems('{"build":99,"ship":-1,"plan":"x"}')).toEqual({ build: 8, ship: 0, plan: 0 });
  });

  it("only goes up and keeps one JSON value", () => {
    const store = fakeStore();
    writeItems({ build: 2 }, store);
    writeItems({ build: 1, ship: 1 }, store);
    expect(readItems(store)).toEqual({ build: 2, ship: 1 });
    expect(store.data.size).toBe(1);
    expect(JSON.parse(store.data.get(ITEMS_KEY)!)).toEqual({ build: 2, ship: 1 });
  });

  it("lists the tiers still to play, line by line", () => {
    expect(earnedTiers(lines)).toEqual({ build: 4, ship: 1, plan: 0 });
    expect(pendingItems(lines, {}).map((s) => `${s.id}${s.tier}`)).toEqual(["build1", "build2", "build3", "build4", "ship1"]);
    expect(pendingItems(lines, { build: 3, ship: 1 }).map((s) => `${s.id}${s.tier}`)).toEqual(["build4"]);
    expect(pendingItems(lines, { build: 4, ship: 1 })).toEqual([]);
    expect(hasNewItem(lines, {})).toBe(true);
    expect(hasNewItem(lines, { build: 4, ship: 1 })).toBe(false);
  });
});

describe("the panel", () => {
  const lines = [
    { id: "build", name: "Build", level: 6 },
    { id: "ship", name: "Ship", level: 0 },
    { id: "tend", name: "Tend", level: 30 },
  ];

  it("shows a revealed item with its name, then what comes next", () => {
    const [build] = itemRows(lines, { build: 2 }, false);
    expect(build).toMatchObject({ tier: 2, name: itemName("build", 2), label: "Build · item 2", next: "next: ??? at Build level 4" });
  });

  it("shows ??? for a line at level 0 or with nothing revealed yet", () => {
    const rows = itemRows(lines, {}, false);
    expect(rows[1]).toMatchObject({ name: null, label: "???", next: "first item at Ship level 1" });
    expect(rows[0]).toMatchObject({ name: null, next: "first item at Build level 1" });
  });

  it("says every item is found, without a count", () => {
    const [, , tend] = itemRows(lines, { tend: 8 }, false);
    expect(tend).toMatchObject({ label: "Tend · item 8", next: "every item found" });
    for (const row of itemRows(lines, { build: 3, tend: 8 }, false)) expect(`${row.label} ${row.next}`).not.toMatch(/\b(of|out of)\s+\d|\b8 items|\btiers?\b/i);
  });

  it("shows no item and no level number in demo, whatever the browser has seen", () => {
    for (const row of itemRows(lines, { build: 5, tend: 8 }, true)) {
      expect(row.name).toBeNull();
      expect(row.label).toBe("???");
      expect(row.next).not.toMatch(/\d/);
    }
    const state = { player: { level: 12 }, character: { figure: "engineer", level: 12, lines } } as unknown as GameState;
    expect(figureChoice(state, "?demo=1").mode).toBe("demo");
  });
});

describe("the secret stays in its folder", () => {
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
  }

  it("keeps item names out of the docs, the readme and the project notes", () => {
    const texts = [...files("docs").filter((f) => f.endsWith(".md")), "README.md", "CLAUDE.md"].map((f) => readFileSync(f, "utf8").toLowerCase());
    const names = LINES.flatMap((line) => itemTiers(line).map((t) => t.name.toLowerCase()));
    const leaked = names.filter((name) => texts.some((t) => t.includes(name)));
    expect(leaked.length, "names found outside the secret folder").toBe(0);
  });
});
