import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";
import { WORLD, WORLD_IDS } from "../src/core/world.js";
import { stateSchema } from "../src/core/state-schema.js";

const box = useSandbox();

type World = {
  default: string;
  world: Array<{ id: string; name: string }>;
  groups: Array<{ id: string; grows: string }>;
  projects: Array<{ id: string; grows: string; growsFrom: string }>;
};

const world = async () => {
  const { result } = await act("world.list");
  if (!result.ok) throw new Error("world.list failed");
  return result.data as World;
};
const stateOf = async () => {
  expect((await act("sync.run")).exitCode).toBe(0);
  return stateSchema.parse(readHomeJson(box, "state.json"));
};

describe("the library of growing things", () => {
  it("has the five things in order", () => {
    expect(WORLD_IDS).toEqual(["tower", "tree", "rocket", "castle", "ship"]);
    expect(WORLD.map((w) => w.name)).toEqual(["Neon tower", "Tree", "Rocket on a launch pad", "Castle", "Ship in a dock"]);
    for (const w of WORLD) expect(w.description.length).toBeGreaterThan(10);
  });

  it("defaults every group and project to the tower", async () => {
    await act("project.track", { name: "Kitchen", group: "life" });
    const w = await world();
    expect(w.default).toBe("tower");
    expect(w.world).toHaveLength(5);
    expect(w.groups.map((g) => g.grows)).toEqual(["tower", "tower", "tower"]);
    expect(w.projects).toEqual([{ id: "kitchen", grows: "tower", growsFrom: "group" }]);
  });

  it("a project follows its group, and its own choice wins", async () => {
    await act("project.track", { name: "Kitchen", group: "life" });
    expect((await act("group.update", { id: "life", grows: "tree" })).exitCode).toBe(0);
    expect((await world()).projects[0]).toEqual({ id: "kitchen", grows: "tree", growsFrom: "group" });
    expect((await act("project.update", { id: "kitchen", grows: "ship" })).exitCode).toBe(0);
    expect((await world()).projects[0]).toEqual({ id: "kitchen", grows: "ship", growsFrom: "project" });
  });

  it("the word default clears the project's own choice", async () => {
    await act("project.track", { name: "Kitchen", group: "life", grows: "castle" });
    expect((await world()).projects[0]).toMatchObject({ grows: "castle", growsFrom: "project" });
    await act("group.update", { id: "life", grows: "rocket" });
    expect((await act("project.update", { id: "kitchen", grows: "default" })).exitCode).toBe(0);
    expect((await world()).projects[0]).toEqual({ id: "kitchen", grows: "rocket", growsFrom: "group" });
    const stored = readHomeJson(box, "tracked.json") as { projects: Array<Record<string, unknown>> };
    expect("grows" in (stored.projects[0] ?? {})).toBe(false);
  });

  it("refuses an unknown id", async () => {
    await act("project.track", { name: "Kitchen", group: "life" });
    expect((await act("group.update", { id: "life", grows: "dragon" })).exitCode).toBe(1);
    expect((await act("project.update", { id: "kitchen", grows: "dragon" })).exitCode).toBe(1);
    expect((await act("project.track", { name: "Other", grows: "dragon" })).exitCode).toBe(1);
    expect((await act("group.add", { name: "Travel", grows: "dragon" })).exitCode).toBe(1);
    expect((await act("group.update", { id: "nope", grows: "tree" })).exitCode).toBe(2);
  });

  it("group.add takes grows", async () => {
    await act("group.add", { name: "Travel", grows: "ship" });
    expect((await world()).groups.find((g) => g.id === "travel")?.grows).toBe("ship");
  });

  it("loads old data files without the fields", async () => {
    await act("project.track", { name: "Kitchen", group: "life" });
    const old = readHomeJson(box, "groups.json") as { groups: Array<Record<string, unknown>> };
    expect(old.groups.every((g) => !("grows" in g))).toBe(true);
    const tracked = readHomeJson(box, "tracked.json") as { projects: Array<Record<string, unknown>> };
    expect(tracked.projects.every((p) => !("grows" in p))).toBe(true);
    expect((await act("group.list")).exitCode).toBe(0);
    expect((await act("project.list")).exitCode).toBe(0);
  });

  it("puts the resolved values in the state, and a second sync changes nothing", async () => {
    await act("project.track", { name: "Kitchen", group: "life" });
    await act("project.track", { name: "Garden", group: "life", grows: "tree" });
    await act("group.update", { id: "life", grows: "castle" });
    const state = await stateOf();
    expect(state.groups.map((g) => [g.id, g.grows])).toEqual([
      ["software", "tower"],
      ["health", "tower"],
      ["life", "castle"],
    ]);
    expect(state.projects.map((p) => [p.id, p.grows, p.growsFrom])).toEqual([
      ["kitchen", "castle", "group"],
      ["garden", "tree", "project"],
    ]);
    expect(state.schemaVersion).toBe(1);
    const before = readFileSync(join(box.home, "state.json"), "utf8");
    const again = await act("sync.run");
    expect(again.result.ok && (again.result.data as { stateChanged: boolean }).stateChanged).toBe(false);
    expect(readFileSync(join(box.home, "state.json"), "utf8")).toBe(before);
  });

  it("--dry-run writes nothing", async () => {
    await act("project.track", { name: "Kitchen", group: "life" });
    const groupsBefore = homeHas(box, "groups.json") ? readFileSync(join(box.home, "groups.json"), "utf8") : null;
    const trackedBefore = readFileSync(join(box.home, "tracked.json"), "utf8");
    expect((await act("group.update", { id: "life", grows: "tree" }, true)).exitCode).toBe(0);
    expect((await act("project.update", { id: "kitchen", grows: "ship" }, true)).exitCode).toBe(0);
    expect(homeHas(box, "groups.json") ? readFileSync(join(box.home, "groups.json"), "utf8") : null).toBe(groupsBefore);
    expect(readFileSync(join(box.home, "tracked.json"), "utf8")).toBe(trackedBefore);
  });

  it("writes an audit line for a real change", async () => {
    await act("group.update", { id: "life", grows: "tree" });
    const lines = readFileSync(join(box.home, "audit.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.at(-1)).toMatchObject({ action: "group.update", inputs: { id: "life", grows: "tree" } });
  });
});
