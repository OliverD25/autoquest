import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIGURE_IDS } from "../src/core/character.js";
import { DEFAULT_LINE, DESIGNED_LINES, earnedRecordIds, levelsOf, parseRecordId, TOOL_MAX_LEVEL } from "../src/core/looks.js";
import { defaultPackPath, LooksPackError, parsePack, readPack, writePack } from "../src/core/looks-pack.js";
import { WORLD_IDS } from "../src/core/world.js";
import { madeUpRecords } from "./helpers-looks.js";

describe("the sealed pack", () => {
  it("gives every record back as it went in, one at a time", () => {
    const records = madeUpRecords();
    const pack = parsePack(writePack(records));
    expect(pack.ids.sort()).toEqual(Object.keys(records).sort());
    expect(pack.open("figure:robot:12")).toEqual(records["figure:robot:12"]);
    expect(pack.open("extra:castle:40")).toEqual(records["extra:castle:40"]);
  });

  it("does not hold a look as readable text", () => {
    const bytes = writePack({ "figure:robot:4": { name: "A plainly visible test name" } });
    expect(bytes.toString("latin1")).not.toContain("plainly visible");
    expect(bytes.toString("latin1")).toContain("figure:robot:4");
  });

  it("gives the same bytes for the same looks", () => {
    expect(writePack(madeUpRecords()).equals(writePack(madeUpRecords()))).toBe(true);
  });

  it("refuses a changed record with a clear line, and keeps the other records readable", () => {
    const bytes = writePack({ "item:build:1": { name: "one" }, "item:build:2": { name: "two" } });
    const changed = Buffer.from(bytes);
    const at = changed.length - 3;
    changed[at] = changed[at]! ^ 0xff;
    const pack = parsePack(changed);
    expect(pack.open("item:build:1")).toEqual({ name: "one" });
    expect(() => pack.open("item:build:2")).toThrow(/item:build:2 is damaged or was changed/);
  });

  it("refuses a file that is not a pack, a damaged index and a missing file", () => {
    expect(() => parsePack(Buffer.from("hello world"))).toThrow(LooksPackError);
    const bytes = writePack({ "item:build:1": { name: "one" } });
    expect(() => parsePack(bytes.subarray(0, 20))).toThrow(/index/);
    expect(() => readPack("no/such/looks.pack")).toThrow(/No looks pack at/);
  });

  it("takes only record ids that say where a look belongs", () => {
    expect(() => writePack({ "figure:robot:shiny-wings": {} })).toThrow(/not a record id/);
    expect(parseRecordId("figure:robot:12")).toEqual({ family: "figure", owner: "robot", level: 12 });
    expect(parseRecordId("figure:robot:0")).toBeNull();
  });
});

describe("the pack in this repo", () => {
  it("is found from the source folder and names its records only by owner and level", () => {
    expect(defaultPackPath().replace(/\\/g, "/")).toMatch(/\/packs\/looks\.pack$/);
    const pack = parsePack(readFileSync(defaultPackPath()));
    const owners: Record<string, readonly string[]> = { figure: FIGURE_IDS, item: [...DESIGNED_LINES, DEFAULT_LINE], extra: WORLD_IDS };
    expect(pack.ids.length).toBeGreaterThan(0);
    for (const id of pack.ids) {
      const ref = parseRecordId(id);
      expect(ref, id).not.toBeNull();
      if (ref!.family === "tool") expect(ref!.level, id).toBeLessThanOrEqual(TOOL_MAX_LEVEL);
      else expect(owners[ref!.family], id).toContain(ref!.owner);
    }
  });
});

describe("what a state has earned", () => {
  it("is every figure up to the character level, each line's tiers and each kind's extras", () => {
    const ids = earnedRecordIds({
      player: { level: 99 },
      character: { level: 6, lines: [{ id: "build", level: 4 }, { id: "money", level: 1 }] },
      projects: [{ grows: "tower", level: 12 }, { grows: "tower", level: 5 }, { grows: "ship", level: 4 }],
    });
    expect([...ids].sort()).toEqual(
      ["extra:tower:10", "extra:tower:5", ...FIGURE_IDS.flatMap((f) => [`figure:${f}:4`, `figure:${f}:5`, `figure:${f}:6`]), "item:build:1", "item:build:2", "item:build:3", "item:other:1"].sort(),
    );
  });

  it("reads an old or odd state without failing", () => {
    expect([...earnedRecordIds({ player: { level: 5 } })]).toHaveLength(FIGURE_IDS.length * 2);
    expect(earnedRecordIds({}).size).toBe(0);
    expect(earnedRecordIds({ player: { level: "40" }, projects: [{ grows: 3, level: 50 }] }).size).toBe(0);
  });

  it("tells the levels that have a record as numbers only", () => {
    expect(levelsOf(["figure:robot:5", "figure:robot:4", "extra:ship:10", "bad"])).toEqual({ figure: { robot: [4, 5] }, item: {}, extra: { ship: [10] }, tool: [] });
  });
});
