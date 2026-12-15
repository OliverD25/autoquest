import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { figureBoxes } from "../web/src/character/figures.js";
import { upgradeName } from "../web/src/character/upgrades.js";
import { refreshLooks, resetLooksRequest } from "../web/src/looks/load.js";
import { clearLooks, hasLook } from "../web/src/looks/store.js";
import type { GameState } from "../web/src/types.js";
import { madeUpRecords } from "./helpers-looks.js";

const state = (level: number) => ({ player: { level }, character: { figure: "robot", chosen: true, level, lines: [] }, projects: [] }) as unknown as GameState;

function answer(level: number): Response {
  const records = Object.fromEntries(Object.entries(madeUpRecords()).filter(([id]) => id.startsWith("figure:") && Number(id.split(":")[2]) <= level));
  return new Response(JSON.stringify({ levels: {}, records }), { status: 200 });
}

beforeEach(() => {
  clearLooks();
  resetLooksRequest();
});

afterEach(() => vi.restoreAllMocks());

describe("loading the earned looks", () => {
  it("asks once per earned set, and again after a level up", async () => {
    const get = vi.fn(async () => answer(5));
    expect(await refreshLooks(state(5), get as never)).toBe(true);
    expect(await refreshLooks(state(5), get as never)).toBe(false);
    expect(get).toHaveBeenCalledTimes(1);
    expect(hasLook("figure:robot:5")).toBe(true);
    get.mockImplementation(async () => answer(6));
    expect(await refreshLooks(state(6), get as never)).toBe(true);
    expect(get).toHaveBeenCalledTimes(2);
    expect(upgradeName("robot", 6)).toBe("Test step 6");
  });

  it("keeps the public looks when the pack is missing or broken, and says so once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const broken = vi.fn(async () => new Response(JSON.stringify({ error: "looks_unavailable", message: "No looks pack at x." }), { status: 503 }));
    expect(await refreshLooks(state(25), broken as never)).toBe(false);
    expect(await refreshLooks(state(26), broken as never)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("No looks pack at x.");
    expect(figureBoxes("robot", 25)).toEqual(figureBoxes("robot", 3));
    expect(figureBoxes("robot", 3).length).toBeGreaterThan(0);
  });
});
