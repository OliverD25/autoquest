import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stateSchema } from "../src/core/state-schema.js";
import { diffStates, toastLines, type Change } from "../web/src/changes.js";
import { scriptedStates } from "../web/src/demo-play.js";

const base = stateSchema.parse(JSON.parse(readFileSync(new URL("../web/fixtures/demo-state.json", import.meta.url), "utf8")));

function edited(change: (state: typeof base) => void): typeof base {
  const next = structuredClone(base);
  change(next);
  return next;
}

const project = (state: typeof base, id: string) => {
  const found = state.projects.find((p) => p.id === id);
  if (!found) throw new Error(`no project ${id}`);
  return found;
};

describe("diffStates", () => {
  it("finds nothing on the first state and when nothing moved", () => {
    expect(diffStates(null, base)).toEqual([]);
    expect(diffStates(base, structuredClone(base))).toEqual([]);
  });

  it("sees XP gained without a level up", () => {
    const next = edited((s) => (project(s, "demo-shop").xp += 40));
    expect(diffStates(base, next)).toEqual([{ kind: "xp", projectId: "demo-shop", name: "Demo Shop", amount: 40 }]);
  });

  it("sees a level up, and it replaces the XP change of that project", () => {
    const next = edited((s) => {
      project(s, "night-bot").level += 1;
      project(s, "night-bot").xp += 100;
    });
    expect(diffStates(base, next)).toEqual([{ kind: "level", projectId: "night-bot", name: "Night Bot", level: 13 }]);
  });

  it("sees a stage point ticked", () => {
    const next = edited((s) => {
      const stage = project(s, "demo-shop").currentStages[0];
      if (stage) stage.pointsMet += 1;
    });
    expect(diffStates(base, next)).toEqual([{ kind: "point", projectId: "demo-shop", name: "Demo Shop", count: 1 }]);
  });

  it("sees an effect appear and go away", () => {
    const appeared = edited((s) => project(s, "demo-shop").effects.push({ id: "rusty", label: "Rusty", detail: "No activity." }));
    expect(diffStates(base, appeared)).toEqual([{ kind: "effect", projectId: "demo-shop", name: "Demo Shop", label: "Rusty", appeared: true }]);
    const gone = edited((s) => (project(s, "pixel-notes").effects = []));
    expect(diffStates(base, gone)).toEqual([{ kind: "effect", projectId: "pixel-notes", name: "Pixel Notes", label: "Rusty", appeared: false }]);
  });

  it("sees a new project and a removed project", () => {
    const added = edited((s) => s.projects.push({ ...structuredClone(project(s, "tiny-tool")), id: "fresh", name: "Fresh" }));
    expect(diffStates(base, added)).toEqual([{ kind: "new-project", projectId: "fresh", name: "Fresh" }]);
    const removed = edited((s) => (s.projects = s.projects.filter((p) => p.id !== "tiny-tool")));
    expect(diffStates(base, removed)).toEqual([{ kind: "removed-project", projectId: "tiny-tool", name: "Tiny Tool" }]);
  });

  it("explains XP that belongs to a group but to no project", () => {
    const next = edited((s) => {
      const group = s.groups.find((g) => g.id === "health");
      if (group) group.xp += 90;
      s.player.xp += 90;
    });
    expect(diffStates(base, next)).toEqual([{ kind: "group-xp", groupId: "health", name: "Health", amount: 90 }]);
  });

  it("does not count project XP twice, and shows the rest of the player XP as plain XP", () => {
    const next = edited((s) => {
      project(s, "demo-shop").xp += 40;
      const group = s.groups.find((g) => g.id === "software");
      if (group) group.xp += 40;
      s.player.xp += 40 + 25;
    });
    expect(diffStates(base, next)).toEqual([
      { kind: "xp", projectId: "demo-shop", name: "Demo Shop", amount: 40 },
      { kind: "other-xp", amount: 25 },
    ]);
  });

  it("announces a player level up first", () => {
    const next = edited((s) => (s.player.level += 1));
    expect(diffStates(base, next)).toEqual([{ kind: "player-level", level: base.player.level + 1 }]);
  });

  it("ignores things that went down", () => {
    const next = edited((s) => (project(s, "demo-shop").xp -= 40));
    expect(diffStates(base, next)).toEqual([]);
  });
});

describe("toastLines", () => {
  const changes: Change[] = Array.from({ length: 6 }, (_, i) => ({ kind: "xp", projectId: `p${i}`, name: `P${i}`, amount: 10 + i }));

  it("says what changed in plain words", () => {
    expect(toastLines([{ kind: "xp", projectId: "a", name: "Demo Shop", amount: 40 }, { kind: "level", projectId: "b", name: "Night Bot", level: 13 }, { kind: "point", projectId: "a", name: "Demo Shop", count: 1 }])).toEqual([
      "Demo Shop: +40 XP",
      "Night Bot reached level 13",
      "Stage point met: Demo Shop",
    ]);
  });

  it("words XP without a project and a player level up", () => {
    expect(toastLines([{ kind: "player-level", level: 2 }, { kind: "group-xp", groupId: "h", name: "Health", amount: 90 }, { kind: "other-xp", amount: 25 }])).toEqual([
      "You reached level 2",
      "Health: +90 XP",
      "+25 XP",
    ]);
  });

  it("keeps four lines and counts the rest", () => {
    const lines = toastLines(changes);
    expect(lines).toHaveLength(5);
    expect(lines[4]).toBe("and 2 more");
    expect(toastLines(changes.slice(0, 4))).toHaveLength(4);
  });
});

describe("the scripted demo", () => {
  it("plays an XP gain, a level up and a stage point, then returns to the start", () => {
    const steps = scriptedStates(base);
    const kinds = [base, ...steps].slice(0, -1).map((from, i) => diffStates(from, steps[i] ?? base).map((c) => c.kind));
    expect(kinds).toEqual([["xp"], ["level"], ["point"], []]);
  });
});
