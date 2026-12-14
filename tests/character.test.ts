import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";
import { FIGURE_IDS, FIGURES } from "../src/core/character.js";
import { stateSchema } from "../src/core/state-schema.js";

const box = useSandbox();

type Shown = { figure: { id: string; name: string }; chosen: boolean; level: number; lines: Array<{ id: string; name: string; source: string; level: number }> };

const show = async () => {
  const { result } = await act("character.show");
  if (!result.ok) throw new Error("character.show failed");
  return result.data as Shown;
};
const sync = async () => {
  expect((await act("sync.run")).exitCode).toBe(0);
  return stateSchema.parse(readHomeJson(box, "state.json"));
};

describe("the character library", () => {
  it("lists the four figures with the engineer as the default", async () => {
    expect(FIGURE_IDS).toEqual(["engineer", "netrunner", "explorer", "robot"]);
    const { result, exitCode } = await act("character.list");
    expect(exitCode).toBe(0);
    if (!result.ok) throw new Error("failed");
    expect(result.data).toEqual({ default: "engineer", figures: FIGURES });
    for (const f of FIGURES) expect(f.description.length).toBeGreaterThan(5);
  });
});

describe("character.show and character.choose", () => {
  it("shows the default figure before any choice, with no state yet", async () => {
    const shown = await show();
    expect(shown.figure.id).toBe("engineer");
    expect(shown.chosen).toBe(false);
    expect(shown.level).toBe(0);
    expect(homeHas(box, "character.json")).toBe(false);
  });

  it("stores a choice and shows it", async () => {
    expect((await act("character.choose", { figure: "robot" })).exitCode).toBe(0);
    expect(readHomeJson(box, "character.json")).toEqual({ version: 1, figure: "robot" });
    const shown = await show();
    expect(shown.figure.id).toBe("robot");
    expect(shown.chosen).toBe(true);
  });

  it("refuses an unknown figure as an input error", async () => {
    expect((await act("character.choose", { figure: "wizard" })).exitCode).toBe(1);
    expect((await act("character.choose", {})).exitCode).toBe(1);
    expect(homeHas(box, "character.json")).toBe(false);
  });

  it("a dry run writes nothing", async () => {
    const { result, exitCode } = await act("character.choose", { figure: "explorer" }, true);
    expect(exitCode).toBe(0);
    if (!result.ok) throw new Error("failed");
    expect(result.changes).toHaveLength(1);
    expect(homeHas(box, "character.json")).toBe(false);
  });

  it("choosing the same figure again is a no-op that says so", async () => {
    await act("character.choose", { figure: "netrunner" });
    const { result, exitCode } = await act("character.choose", { figure: "netrunner" });
    expect(exitCode).toBe(0);
    if (!result.ok) throw new Error("failed");
    expect(result.changes).toEqual([]);
    expect(JSON.stringify(result.data)).toContain("already chosen");
  });

  it("changes nothing else: level, XP, lines, events and tasks stay equal", async () => {
    await act("task.add", { title: "Water the plants", group: "life", minutes: 10 });
    await act("task.done", { id: "t1" });
    await sync();
    const files = ["tasks.json", "events.jsonl", "groups.json"];
    const read = (f: string) => (homeHas(box, f) ? readFileSync(join(box.home, f), "utf8") : null);
    const before = files.map(read);
    const shownBefore = await show();
    await act("character.choose", { figure: "explorer" });
    const shownAfter = await show();
    expect(files.map(read)).toEqual(before);
    expect(shownAfter.level).toBe(shownBefore.level);
    expect(shownAfter.lines).toEqual(shownBefore.lines);
    expect(shownAfter.figure.id).toBe("explorer");
  });
});

describe("the character block of the game state", () => {
  it("has the four stat lines and one line for each non-code group", async () => {
    const state = await sync();
    expect(state.character?.figure).toBe("engineer");
    expect(state.character?.chosen).toBe(false);
    expect(state.character?.level).toBe(state.player.level);
    expect(state.character?.lines.map((l) => [l.id, l.source])).toEqual([
      ["build", "stat"],
      ["ship", "stat"],
      ["plan", "stat"],
      ["tend", "stat"],
      ["health", "group"],
      ["life", "group"],
    ]);
  });

  it("follows the groups in the data", async () => {
    await act("group.add", { name: "Travel" });
    await act("group.remove", { id: "health" });
    const state = await sync();
    expect(state.character?.lines.filter((l) => l.source === "group").map((l) => l.id)).toEqual(["life", "travel"]);
  });

  it("a group with a code project gives no line", async () => {
    await act("group.add", { name: "Tools" });
    await act("project.track", { name: "Widget", group: "tools", path: box.work });
    const state = await sync();
    expect(state.character?.lines.map((l) => l.id)).not.toContain("tools");
  });

  it("shows the choice after the next sync, and show lists the lines", async () => {
    await act("character.choose", { figure: "netrunner" });
    const state = await sync();
    expect(state.character).toMatchObject({ figure: "netrunner", chosen: true });
    expect((await show()).lines).toEqual(state.character?.lines);
  });

  it("an old state without the block still loads", async () => {
    const state = await sync();
    const old: Record<string, unknown> = { ...state };
    delete old.character;
    writeFileSync(join(box.home, "state.json"), JSON.stringify(old));
    expect(stateSchema.parse(readHomeJson(box, "state.json")).character).toBeUndefined();
    const shown = await show();
    expect(shown.lines).toEqual([]);
    expect(shown.figure.id).toBe("engineer");
  });
});
