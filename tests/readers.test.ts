import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.js";
import { scoreEvents, sumStats } from "../src/core/scoring.js";
import { planSync } from "../src/core/sync.js";
import { readers } from "../src/readers/index.js";
import { setOutsideForTests } from "../src/readers/outside.js";
import { act, useSandbox } from "./helpers.js";
import { NOW, syncData, trackedRepo } from "./reader-helpers.js";

const box = useSandbox();

describe("reader.list", () => {
  it("lists every reader with id, title, needs, on and the reason when off", async () => {
    setOutsideForTests({
      env: {},
      run: async () => {
        throw Object.assign(new Error("no gh"), { code: "ENOENT" });
      },
    });
    const r = await act("reader.list", {}, false, NOW);
    expect(r.exitCode).toBe(0);
    const list = (r.result.ok ? r.result.data : null) as { readers: Array<Record<string, unknown>> };
    expect(list.readers.map((x) => x.id)).toEqual(readers.map((x) => x.id));
    expect(list.readers[0]).toEqual({ id: "git", title: "Git history", needs: expect.any(String), on: true });
    expect(list.readers.find((x) => x.id === "github-prs")).toMatchObject({ on: false, reason: "the GitHub tool gh is not installed" });
    expect(list.readers.find((x) => x.id === "notion")).toMatchObject({ on: false, reason: "NOTION_TOKEN is not set" });
  });
});

describe("the sync and a reader that fails", () => {
  it("a reader that throws gives one note and the sync goes on", async () => {
    await trackedRepo(box, "widget", { repo: "https://github.com/acme-co/widget" });
    setOutsideForTests({
      run: async (_f, args) => {
        if (args[0] === "auth") return { stdout: "" };
        return { stdout: "not json" };
      },
    });
    const r = await act("sync.run", {}, false, NOW);
    expect(r.exitCode).toBe(0);
    expect(syncData(r).newEvents).toBe(1);
    expect(syncData(r).notes.filter((n) => n.startsWith("reader github-prs failed for widget: "))).toHaveLength(1);
  });

  it("a plan with no links never asks gh or Notion", async () => {
    await trackedRepo(box, "widget", {});
    setOutsideForTests({
      run: async () => {
        throw new Error("must not run");
      },
      fetch: async () => {
        throw new Error("must not fetch");
      },
    });
    const plan = await planSync(NOW);
    expect(plan.notes.filter((n) => n.startsWith("reader "))).toEqual([]);
  });
});

let n = 0;
const ev = (kind: GameEvent["kind"], day: string): GameEvent => {
  n++;
  return { id: `x${n}`, projectId: "demo", kind, at: `${day}T12:00:00.000Z`, title: "t", data: {} };
};

describe("scoring of pull requests and cards", () => {
  it("pr_merged pays 20 XP and 2 Ship; card_done pays 30 XP and 2 Ship", () => {
    const scored = scoreEvents([ev("pr_merged", "2026-03-01"), ev("card_done", "2026-03-02")]);
    expect(scored.map((s) => s.baseXp)).toEqual([20, 30]);
    expect(sumStats(scored)).toEqual({ build: 0, plan: 0, ship: 4, tend: 0 });
  });

  it("pr_merged counts toward the daily project cap, card_done does not", () => {
    const day = "2026-03-01";
    const prs = scoreEvents(Array.from({ length: 20 }, () => ev("pr_merged", day)));
    expect(prs.reduce((s, e) => s + e.baseXp, 0)).toBeLessThan(20 * 20);
    const cards = scoreEvents(Array.from({ length: 8 }, () => ev("card_done", day)));
    expect(cards.reduce((s, e) => s + e.baseXp, 0)).toBe(8 * 30);
  });

  it("scores at most 10 done cards per project and day; the rest score 0 and give no points", () => {
    const cards = scoreEvents([...Array.from({ length: 12 }, () => ev("card_done", "2026-03-01")), ev("card_done", "2026-03-02")]);
    expect(cards.filter((c) => c.day === "2026-03-01").map((c) => c.baseXp)).toEqual([...Array(10).fill(30), 0, 0]);
    expect(cards.at(-1)?.baseXp).toBe(30);
    expect(sumStats(cards).ship).toBe(22);
  });
});
