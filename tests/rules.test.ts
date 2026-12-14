import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.js";
import { scoreEvents } from "../src/core/scoring.js";
import { act, useSandbox } from "./helpers.js";

const box = useSandbox();

const commitOn = (id: string, day: string, changedLines: number): GameEvent => ({
  id,
  projectId: "demo-shop",
  kind: "commit",
  at: `${day}T12:00:00.000Z`,
  title: id,
  data: { changedLines },
});

describe("fair rules start day", () => {
  it("scores days before the start as before: a tiny commit pays 5 and a big day is not capped", () => {
    const events = [
      commitOn("old-tiny", "2026-01-01", 1),
      ...Array.from({ length: 9 }, (_, i) => ({ ...commitOn(`old${i}`, "2026-01-02", 50), kind: "merge" as const })),
      commitOn("new-tiny", "2026-01-10", 1),
    ];
    const scored = scoreEvents(events, { fairRulesFrom: "2026-01-10" });
    const xp = (id: string) => scored.find((s) => s.id === id)?.baseXp;
    expect(xp("old-tiny")).toBe(5);
    expect(scored.filter((s) => s.id.startsWith("old") && s.id !== "old-tiny").reduce((n, s) => n + s.baseXp, 0)).toBe(360);
    expect(xp("new-tiny")).toBe(1);
  });

  it("applies the rules on the start day itself", () => {
    const scored = scoreEvents([commitOn("a", "2026-01-10", 2), commitOn("b", "2026-01-09", 2)], { fairRulesFrom: "2026-01-10" });
    expect(scored.map((s) => s.baseXp)).toEqual([5, 1]);
  });

  it("writes rules.json once, on the first changing command, and never changes it", async () => {
    const file = join(box.home, "rules.json");
    await act("group.list");
    expect(existsSync(file)).toBe(false);
    await act("group.add", { name: "First" }, false, new Date(2026, 5, 1, 12));
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ fairRulesFrom: "2026-06-01" });
    await act("group.add", { name: "Second" }, false, new Date(2026, 8, 1, 12));
    await act("sync.run", {}, false, new Date(2026, 9, 1, 12));
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ fairRulesFrom: "2026-06-01" });
  });

  it("does not write rules.json on a dry run, even for sync", async () => {
    await act("sync.run", {}, true);
    await act("group.add", { name: "Dry" }, true);
    expect(existsSync(join(box.home, "rules.json"))).toBe(false);
  });
});
