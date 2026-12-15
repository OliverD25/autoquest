import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { earnedRecordIds, levelsOf, parseRecordId, TOOL_MAX_LEVEL, toolRecordId } from "../src/core/looks.js";
import { stateSchema } from "../src/core/state-schema.js";
import { placedItems } from "../web/src/character/items.js";
import { earnedTiers, hasNewItem, pendingItems } from "../web/src/character/items-state.js";
import { clearLooks } from "../web/src/looks/store.js";
import { isToolLine, toolLineId, toolLinesOf } from "../web/src/tools/lines.js";
import { listedTools, NO_TOOLS_TEXT, projectToolLines, toolLinks, toolViews } from "../web/src/tools/model.js";
import { roleColour, toolBoxes, toolLookLevel } from "../web/src/tools/module.js";
import { TOOL_COLOURS, toolColour } from "../web/src/tools/palette.js";
import { assignToolSpots, MAX_SHOWN_TOOLS, placedTools, shownTools, TOOL_ROOM, TOOL_SPOTS } from "../web/src/tools/spots.js";
import type { GameState } from "../web/src/types.js";
import { plateBoxes } from "../web/src/character/figures.js";
import { SPOTS, SPOT_SIZE } from "../web/src/character/items.js";
import { installMadeUpLooks } from "./helpers-looks.js";

beforeEach(installMadeUpLooks);

type Use = NonNullable<GameState["tools"]>[number]["uses"][number];
const use = (extra: Partial<Use>): Use => ({ tracked: true, proven: false, lost: false, ...extra });

function state(tools: NonNullable<GameState["tools"]>): GameState {
  const project = (id: string, name: string) => ({ id, name });
  return { projects: [project("home", "Home Shop"), project("blog", "Blog"), project("notes", "Notes")], tools } as unknown as GameState;
}

const kit = (uses: Use[], level = uses.filter((u) => u.proven).length) => ({ id: "kit", name: "Pocket kit", home: "home", level, uses });

describe("tool colours", () => {
  it("are the same for the same id and come from the fixed palette", () => {
    for (const id of ["kit", "sign-in", "x", "a-very-long-tool-id", ""]) {
      expect(toolColour(id)).toBe(toolColour(id));
      expect(TOOL_COLOURS).toContain(toolColour(id));
    }
    expect(TOOL_COLOURS.slice(0, 4)).toEqual(["#4fe3b0", "#5fd4ff", "#ffc857", "#ff6fae"]);
    expect(new Set(TOOL_COLOURS).size).toBe(TOOL_COLOURS.length);
  });

  it("spread over the palette", () => {
    const used = new Set(Array.from({ length: 60 }, (_, i) => toolColour(`tool-${i}`)));
    expect(used.size).toBeGreaterThanOrEqual(7);
  });
});

describe("the tool panel text", () => {
  it("has one chip for each kind of use", () => {
    const [view] = toolViews(
      state([
        kit([
          use({ project: "blog", proven: true }),
          use({ project: "notes" }),
          use({ name: "Side quest", tracked: false }),
          use({ project: "notes", proven: true, lost: true }),
        ]),
      ]),
    );
    expect(view?.uses.map((u) => u.text)).toEqual(["Blog · proven", "Notes · no proof, no XP", "Side quest · not tracked", "Notes · proof lost"]);
    expect(view?.homeName).toBe("Home Shop");
    expect(view?.level).toBe(2);
  });

  it("says 'next look' only from level 1 and keeps the empty line", () => {
    const views = toolViews(state([kit([]), { ...kit([use({ project: "blog", proven: true })]), id: "b" }]));
    expect(views.map((v) => [v.id, v.nextLook])).toEqual([["b", true], ["kit", false]]);
    expect(NO_TOOLS_TEXT).toBe("No shared tools yet. Tell the chat about a tool you reuse.");
    expect(toolViews({ projects: [] } as unknown as GameState)).toEqual([]);
  });

  it("lists the eight highest levels and counts the rest", () => {
    const tools = Array.from({ length: 11 }, (_, i) => ({ id: `t${String(i).padStart(2, "0")}`, name: `Tool ${i}`, home: "home", level: i === 10 ? 5 : 0, uses: [] }));
    const { shown, more } = listedTools(toolViews(state(tools)));
    expect(shown).toHaveLength(8);
    expect(shown[0]?.id).toBe("t10");
    expect(more).toBe(3);
  });
});

describe("tool lines in the world", () => {
  it("exist only for proven uses of tracked projects, dashed when the proof is lost", () => {
    const links = toolLinks(
      state([
        kit([use({ project: "blog", proven: true }), use({ project: "notes" }), use({ name: "Side quest", tracked: false }), use({ project: "ghost", proven: true })]),
        { id: "old", name: "Old", home: "home", level: 1, uses: [use({ project: "notes", proven: true, lost: true })] },
      ]),
    );
    expect(links.map((l) => [l.tool, l.from, l.to, l.lost])).toEqual([["kit", "home", "blog", false], ["old", "home", "notes", true]]);
    expect(links[0]?.colour).toBe(toolColour("kit"));
  });

  it("writes the two side card lines and leaves out an empty one", () => {
    const s = state([kit([use({ project: "blog", proven: true }), use({ project: "notes", proven: true, lost: true })], 1)]);
    expect(projectToolLines(s, "home")).toEqual(["Tools born here: Pocket kit LVL 1"]);
    expect(projectToolLines(s, "blog")).toEqual(["Uses tools: Pocket kit"]);
    expect(projectToolLines(s, "notes")).toEqual([]);
  });
});

describe("tool looks and levels", () => {
  it("earns tool records only up to the tool's level, never above the last look", () => {
    expect([...earnedRecordIds({ tools: [{ level: 0 }, { level: 1 }] })]).toEqual([]);
    expect([...earnedRecordIds({ tools: [{ level: 4 }, { level: 2 }] })].sort()).toEqual(["tool:2", "tool:3", "tool:4"]);
    const top = [...earnedRecordIds({ tools: [{ level: 99 }] })];
    expect(top).toHaveLength(TOOL_MAX_LEVEL - 1);
    expect(top.every((id) => (parseRecordId(id)?.level ?? 99) <= TOOL_MAX_LEVEL)).toBe(true);
  });

  it("parses the record id and lists its levels as numbers", () => {
    expect(parseRecordId(toolRecordId(3))).toEqual({ family: "tool", owner: "", level: 3 });
    expect(parseRecordId("tool:0")).toBeNull();
    expect(parseRecordId("tool:x")).toBeNull();
    expect(levelsOf(["tool:3", "tool:2", "item:build:1"]).tool).toEqual([2, 3]);
  });

  it("draws level 0 and 1 from public code, and level 2 and up only from a record", () => {
    const dark = toolBoxes("#4fe3b0", 0);
    const lit = toolBoxes("#4fe3b0", 1);
    expect(dark.some((b) => b.g)).toBe(false);
    expect(lit.filter((b) => b.g).map((b) => b.c)).toEqual(["#4fe3b0", "#4fe3b0"]);
    expect(toolBoxes("#4fe3b0", 3)).not.toEqual(lit);
    clearLooks();
    expect(toolLookLevel(5)).toBe(1);
    expect(toolBoxes("#4fe3b0", 5)).toEqual(lit);
  });

  it("fills the colour roles with the tool colour and shows the last look above it", () => {
    expect(roleColour("tool", "#336699")).toBe("#336699");
    expect(roleColour("#123456", "#336699")).toBe("#123456");
    expect(roleColour("tool-light", "#336699")).not.toBe("#336699");
    expect(toolBoxes("#336699", 3).some((b) => b.c === "#336699")).toBe(true);
    expect(toolLookLevel(40)).toBe(TOOL_MAX_LEVEL);
    expect(toolBoxes("#336699", 40)).toEqual(toolBoxes("#336699", TOOL_MAX_LEVEL));
  });
});

describe("tools on the plate", () => {

  it("have eight spots that do not overlap each other, the habit spots or the figure's feet, and stay on the plate", () => {
    const plate = plateBoxes("#111111", "#222222")[0]!;
    const room = (s: { x: number; y: number }) => ({ x0: s.x + TOOL_ROOM.x0, x1: s.x + TOOL_ROOM.x1, y0: s.y + TOOL_ROOM.y0, y1: s.y + TOOL_ROOM.y1 });
    const hit = (a: ReturnType<typeof room>, b: ReturnType<typeof room>) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    expect(TOOL_SPOTS).toHaveLength(MAX_SHOWN_TOOLS);
    TOOL_SPOTS.forEach((a, i) => {
      TOOL_SPOTS.forEach((b, j) => i < j && expect(hit(room(a), room(b)), `tool spots ${i} and ${j}`).toBe(false));
      for (const s of SPOTS) expect(hit(room(a), { x0: s.x, x1: s.x + SPOT_SIZE, y0: s.y, y1: s.y + SPOT_SIZE }), `tool spot ${i} and a habit spot`).toBe(false);
      expect(hit(room(a), { x0: -0.7, x1: 2.7, y0: -1.0, y1: 1.6 }), `tool spot ${i} and the feet`).toBe(false);
      const r = room(a);
      expect(r.x0).toBeGreaterThanOrEqual(plate.x);
      expect(r.x1).toBeLessThanOrEqual(plate.x + plate.w);
      expect(r.y0).toBeGreaterThanOrEqual(plate.y);
      expect(r.y1).toBeLessThanOrEqual(plate.y + plate.d);
    });
  });

  it("keep the public modules inside the room of their spot", () => {
    for (const level of [0, 1, 3]) {
      for (const b of toolBoxes("#4fe3b0", level)) {
        expect(b.x).toBeGreaterThanOrEqual(TOOL_ROOM.x0);
        expect(b.x + b.w).toBeLessThanOrEqual(TOOL_ROOM.x1);
        expect(b.y).toBeGreaterThanOrEqual(TOOL_ROOM.y0);
        expect(b.y + b.d).toBeLessThanOrEqual(TOOL_ROOM.y1);
      }
    }
  });

  it("show the eight highest levels, give each a stable spot by id, and draw none past eight", () => {
    const tools = Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, level: i }));
    const shown = shownTools(tools);
    expect(shown.map((t) => t.id)).toEqual(["t9", "t8", "t7", "t6", "t5", "t4", "t3", "t2"]);
    const spots = assignToolSpots(shown.map((t) => t.id));
    expect([...spots.values()].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const one = { t2: 1 };
    expect(placedTools(shown, one).length).toBe(toolBoxes("#000000", 1).length + 7 * toolBoxes("#000000", 0).length);
    expect(placedTools([], {})).toEqual([]);
  });

  it("go through the item reveal as their own lines", () => {
    const lines = toolLinesOf(state([kit([use({ project: "blog", proven: true }), use({ project: "notes", proven: true })])]));
    expect(lines).toEqual([{ id: "tool:kit", name: "Pocket kit", level: 2 }]);
    expect(isToolLine(toolLineId("kit"))).toBe(true);
    expect(isToolLine("build")).toBe(false);
    expect(earnedTiers(lines)).toEqual({ "tool:kit": 2 });
    expect(earnedTiers([{ id: "tool:big", name: "Big", level: 30 }])).toEqual({ "tool:big": TOOL_MAX_LEVEL });
    expect(pendingItems(lines, { "tool:kit": 1 })).toEqual([{ id: "tool:kit", name: "Pocket kit", tier: 2 }]);
    expect(hasNewItem(lines, { "tool:kit": 2 })).toBe(false);
    // A tool that has revealed nothing yet is still on the plate, as the dark outline.
    expect(placedItems(lines, {})).toEqual(placedTools([{ id: "kit", level: 2 }], {}));
    expect(placedItems(lines, { "tool:kit": 2 }).some((b) => b.g)).toBe(true);
  });
});

describe("the demo", () => {
  const demo = stateSchema.parse(JSON.parse(readFileSync(new URL("../web/fixtures/demo-state.json", import.meta.url), "utf8")));

  it("shows two or three made-up tools, at level 0 and 1 only, born in and used by demo projects", () => {
    const tools = demo.tools ?? [];
    expect(tools.length).toBeGreaterThanOrEqual(2);
    expect(tools.length).toBeLessThanOrEqual(3);
    expect(tools.every((t) => t.level <= 1)).toBe(true);
    expect(new Set(tools.map((t) => t.level))).toEqual(new Set([0, 1]));
    const ids = new Set(demo.projects.map((p) => p.id));
    for (const t of tools) {
      expect(ids.has(t.home)).toBe(true);
      for (const u of t.uses) if (u.project) expect(ids.has(u.project)).toBe(true);
    }
    expect(earnedRecordIds(demo as never).size).toBeGreaterThan(0);
    expect([...earnedRecordIds({ tools: demo.tools })]).toEqual([]);
    const kinds = new Set(toolViews(demo as unknown as GameState).flatMap((v) => v.uses.map((u) => u.kind)));
    expect(kinds).toEqual(new Set(["proven", "none", "untracked", "lost"]));
    expect(toolLinks(demo as unknown as GameState).some((l) => l.lost)).toBe(true);
  });
});
