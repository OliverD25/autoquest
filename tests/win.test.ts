import { describe, expect, it } from "vitest";
import type { GameState } from "../src/core/state-schema.js";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();
const NOW = new Date(2026, 11, 14, 12, 0, 0);

describe("win.log", () => {
  it("records a finished task that a sync pays like task.done", async () => {
    const r = await act("win.log", { title: "Fixed the tap", minutes: 20, note: "plumber not needed" }, false, NOW);
    expect(r.exitCode).toBe(0);
    expect(r.result.ok && r.result.audit_id).toMatch(/^a_20261214_/);
    await act("sync.run", {}, false, NOW);
    const state = readHomeJson(box, "state.json") as GameState;
    expect(state.tasks.doneToday).toMatchObject([{ title: "Fixed the tap", group: "life", minutes: 20, xp: 30 }]);
    expect(state.player.xp).toBe(30);
    const again = await act("sync.run", {}, false, NOW);
    expect(again.result.ok && (again.result.data as { newEvents: number }).newEvents).toBe(0);
  });

  it("takes a project, which fixes the group", async () => {
    await act("project.track", { name: "Demo App", path: box.work, kind: "plain" }, false, NOW);
    const r = await act("win.log", { title: "Shipped it", project: "demo-app" }, false, NOW);
    expect(r.result.ok && (r.result.data as { task: { group: string } }).task.group).toBeTruthy();
    expect((await act("win.log", { title: "x", project: "nope" }, false, NOW)).exitCode).toBe(2);
  });

  it("writes nothing on a dry run", async () => {
    const r = await act("win.log", { title: "Fixed the tap" }, true, NOW);
    expect(r.result.ok && r.result.dry_run).toBe(true);
    expect(homeHas(box, "tasks.json")).toBe(false);
    expect(homeHas(box, "audit.jsonl")).toBe(false);
  });
});
