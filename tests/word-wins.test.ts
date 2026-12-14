import { describe, expect, it } from "vitest";
import { appendEvents } from "../src/core/event-log.js";
import type { GameEvent } from "../src/core/events.js";
import { scoreEvents } from "../src/core/scoring.js";
import type { GameState } from "../src/core/state-schema.js";
import { act, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();
const NOW = new Date(2026, 11, 14, 12, 0, 0);
const LATER = new Date(2026, 11, 16, 12, 0, 0);
const DAY = "2026-12-14";
const LINK = "https://example.com/pull/7";

async function twoProjects() {
  await act("project.track", { name: "Code App", path: box.work }, false, NOW);
  await act("project.track", { name: "Plain Thing" }, false, NOW);
}

type Data = { task: { id: string; proof?: string; link?: string; isNote?: boolean }; xp: number; proof: string; note?: boolean; message: string };
const win = async (input: Record<string, unknown>, dry = false) => {
  const r = await act("win.log", { title: "Did a thing", minutes: 10, ...input }, dry, NOW);
  return { r, data: (r.result.ok ? r.result.data : null) as Data | null };
};
const stateOf = async () => {
  await act("sync.run", {}, false, LATER);
  return readHomeJson(box, "state.json") as GameState;
};

describe("win.log link and proof", () => {
  it("takes one http or https link and refuses anything else with exit 2", async () => {
    await twoProjects();
    expect((await win({ project: "code-app", link: LINK })).r.exitCode).toBe(0);
    expect((await win({ project: "code-app", link: "http://example.com/x" })).r.exitCode).toBe(0);
    for (const link of ["ftp://example.com/x", "javascript:alert(1)", "not a link", "example.com/x", "https://"]) {
      const { r } = await win({ project: "code-app", link });
      expect(r.exitCode, link).toBe(2);
      expect(r.result.ok).toBe(false);
    }
  });

  it("stores how the win is backed on the task and on the event", async () => {
    await twoProjects();
    const { data } = await win({ project: "code-app", link: LINK, note: "fixed" });
    expect(data?.task).toMatchObject({ proof: "link", link: LINK });
    const word = await win({ group: "life" });
    expect(word.data?.task).toMatchObject({ proof: "word" });
    expect(word.data?.task.link).toBeUndefined();
    await act("sync.run", {}, false, LATER);
    const events = (await import("../src/core/event-log.js")).loadEvents;
    const stored = (await events()).filter((e) => e.kind === "task_done");
    expect(stored.map((e) => e.data.proof).sort()).toEqual(["link", "word"]);
    expect(stored.find((e) => e.data.proof === "link")?.data.link).toBe(LINK);
  });
});

describe("scoring by kind and proof", () => {
  it("scores a code project win with a link as a normal win", async () => {
    await twoProjects();
    const { data } = await win({ project: "code-app", link: LINK });
    expect(data).toMatchObject({ xp: 15, proof: "link" });
    expect(data?.note).toBeUndefined();
    const state = await stateOf();
    expect(state.projects.find((p) => p.id === "code-app")?.xp).toBe(15);
  });

  it("saves a code project win with no link as a note: shown, 0 XP", async () => {
    await twoProjects();
    const { data } = await win({ project: "code-app" });
    expect(data).toMatchObject({ xp: 0, proof: "word", note: true });
    expect(data?.message).toMatch(/note/);
    expect(data?.message).toMatch(/--link/);
    expect(data?.message).toMatch(/judge/);
    await act("sync.run", {}, false, NOW);
    const state = readHomeJson(box, "state.json") as GameState;
    expect(state.projects.find((p) => p.id === "code-app")?.xp).toBe(0);
    expect(state.player.xp).toBe(0);
    expect(state.log[0]).toMatchObject({ projectId: "code-app", xp: 0, proof: "word", note: true });
    expect(state.tasks.doneToday).toMatchObject([{ title: "Did a thing", xp: 0, proof: "word", note: true }]);
  });

  it("pays a plain project and a group win on the owner's word, with or without a link", async () => {
    await twoProjects();
    expect((await win({ project: "plain-thing" })).data).toMatchObject({ xp: 15, proof: "word" });
    expect((await win({ group: "life" })).data).toMatchObject({ xp: 15, proof: "word" });
    expect((await win({ group: "life", link: LINK })).data).toMatchObject({ xp: 15, proof: "link" });
    const state = await stateOf();
    expect(state.player.xp).toBeGreaterThanOrEqual(45);
    expect(state.projects.find((p) => p.id === "plain-thing")?.xp).toBe(15);
    expect(state.log.every((e) => e.note === undefined && e.proof === undefined)).toBe(true);
  });

  it("says in a dry run what it would give, and writes nothing", async () => {
    await twoProjects();
    const note = await win({ project: "code-app" }, true);
    expect(note.r.result.ok && note.r.result.dry_run).toBe(true);
    expect(note.data).toMatchObject({ xp: 0, note: true });
    const paid = await win({ project: "code-app", link: LINK }, true);
    expect(paid.data?.xp).toBe(15);
  });

  it("keeps the XP of old wins: an event with no proof field is paid as before", () => {
    const old: GameEvent = { id: "task:t1", projectId: "code-app", kind: "task_done", at: new Date(2026, 5, 1).toISOString(), title: "Old win", data: { minutes: 10 } };
    expect(scoreEvents([old])[0]?.xp).toBe(15);
    const note: GameEvent = { ...old, id: "task:t2", data: { minutes: 10, proof: "word", isNote: true } };
    expect(scoreEvents([note])[0]?.xp).toBe(0);
    const linked: GameEvent = { ...old, id: "task:t3", data: { minutes: 10, proof: "link", link: LINK } };
    expect(scoreEvents([linked])[0]?.xp).toBe(15);
  });

  it("does not let a silent note make an active day or end idleness", async () => {
    await twoProjects();
    await win({ project: "code-app" });
    const state = await stateOf();
    expect(state.player.streakDays).toBe(0);
    expect(state.projects.find((p) => p.id === "code-app")?.lastEvent).toBeNull();
  });
});

describe("the judge and notes", () => {
  const answer = (extra: Record<string, unknown> = {}) => ({
    day: DAY,
    recap: "A quiet day.",
    questNames: [],
    bonus: { xp: 0, reason: "none" },
    farming: [],
    ...extra,
  });
  const merge = (id: string): GameEvent => ({ id, projectId: "code-app", kind: "merge", at: new Date(2026, 11, 14, 10, 0, 0).toISOString(), title: `Merged ${id}`, data: {} });

  // Two merges give 80 rule XP, so the day's limit is 20. A 10 minute note is worth at most 15.
  async function seedDay() {
    await twoProjects();
    await appendEvents([merge("m1"), merge("m2")]);
    const { data } = await win({ project: "code-app", note: "wired the webhook" });
    await act("sync.run", {}, false, LATER);
    return `task:${data?.task.id}`;
  }

  it("lists the notes of the day in their own section and explains them in the prompt", async () => {
    const id = await seedDay();
    const r = await act("judge.prepare", { day: DAY }, false, LATER);
    const packet = r.result.ok ? (r.result.data as { notes: Array<Record<string, unknown>>; events: Array<{ id: string }>; answerFormat: string; maxBonus: number }) : null;
    expect(packet?.maxBonus).toBe(20);
    expect(packet?.notes).toEqual([{ id, project: "Code App", title: "Did a thing", note: "wired the webhook", minutes: 10, maxXp: 15 }]);
    expect(packet?.events.map((e) => e.id)).not.toContain(id);
    expect(packet?.answerFormat).toContain("noteRewards");
    const { RULES } = await import("../src/judge/runner.js");
    expect(RULES).toMatch(/notes/);
    expect(RULES).toMatch(/believable/);
  });

  it("rewards a note: the XP goes to the note's project and the player, and judge.list shows it", async () => {
    const id = await seedDay();
    const r = await act("judge.apply", answer({ bonus: { xp: 5, reason: "ok" }, noteRewards: [{ eventId: id, xp: 15, reason: "two merges that day" }] }), false, LATER);
    expect(r.exitCode).toBe(0);
    const state = await stateOf();
    const project = state.projects.find((p) => p.id === "code-app");
    expect(project?.xp).toBe(80 + 15);
    expect(state.player.xp).toBe(80 + 15 + 5);
    expect(state.log.find((e) => e.title === "Did a thing")).toMatchObject({ xp: 15, note: true, proof: "word", rewarded: "judge" });
    const list = await act("judge.list", {}, false, LATER);
    expect(list.result.ok && (list.result.data as { days: Array<{ noteRewards: unknown[] }> }).days[0]?.noteRewards).toHaveLength(1);
  });

  it("refuses a reward for something that is not a note of the day, a reward above a normal win, and a double reward", async () => {
    const id = await seedDay();
    const refuse = async (rewards: unknown[]) => (await act("judge.apply", answer({ noteRewards: rewards }), false, LATER)).result;
    const unknown = await refuse([{ eventId: "task:t99", xp: 1, reason: "x" }]);
    expect(!unknown.ok && unknown.error.code).toBe("not_a_note");
    const merged = await refuse([{ eventId: "m1", xp: 1, reason: "x" }]);
    expect(!merged.ok && merged.error.code).toBe("not_a_note");
    const high = await refuse([{ eventId: id, xp: 16, reason: "x" }]);
    expect(!high.ok && high.error.code).toBe("note_reward_too_high");
    const twice = await refuse([{ eventId: id, xp: 1, reason: "x" }, { eventId: id, xp: 2, reason: "y" }]);
    expect(!twice.ok && twice.error.code).toBe("duplicate_reward");
    const fraction = await refuse([{ eventId: id, xp: 1.5, reason: "x" }]);
    expect(fraction.ok).toBe(false);
    const negative = await refuse([{ eventId: id, xp: -1, reason: "x" }]);
    expect(negative.ok).toBe(false);
  });

  it("keeps the bonus and all rewards within the day's limit, and rejects a broken answer whole", async () => {
    const id = await seedDay();
    const over = await act("judge.apply", answer({ bonus: { xp: 6, reason: "ok" }, noteRewards: [{ eventId: id, xp: 15, reason: "x" }] }), false, LATER);
    expect(over.exitCode).toBe(2);
    expect(!over.result.ok && over.result.error.code).toBe("bonus_and_rewards_too_high");
    const exact = await act("judge.apply", answer({ bonus: { xp: 5, reason: "ok" }, noteRewards: [{ eventId: id, xp: 15, reason: "x" }] }), false, LATER);
    expect(exact.exitCode).toBe(0);
    const state = await stateOf();
    expect(state.player.xp).toBe(100);
  });

  it("replaces the rewards when the day is judged again, without counting twice", async () => {
    const id = await seedDay();
    await act("judge.apply", answer({ noteRewards: [{ eventId: id, xp: 15, reason: "x" }] }), false, LATER);
    expect((await stateOf()).projects.find((p) => p.id === "code-app")?.xp).toBe(95);
    const refused = await act("judge.apply", answer({ noteRewards: [{ eventId: id, xp: 10, reason: "y" }] }), false, LATER);
    expect(refused.exitCode).toBe(2);
    const again = await act("judge.apply", answer({ noteRewards: [{ eventId: id, xp: 10, reason: "y" }], replace: true }), false, LATER);
    expect(again.exitCode).toBe(0);
    expect((await stateOf()).projects.find((p) => p.id === "code-app")?.xp).toBe(90);
    await act("judge.apply", answer({ replace: true }), false, LATER);
    expect((await stateOf()).projects.find((p) => p.id === "code-app")?.xp).toBe(80);
  });

  it("still accepts an answer with no noteRewards field", async () => {
    await seedDay();
    const r = await act("judge.apply", answer(), false, LATER);
    expect(r.exitCode).toBe(0);
  });

  it("refuses a reward when the day has no rule XP to give", async () => {
    await twoProjects();
    const { data } = await win({ project: "code-app" });
    await act("sync.run", {}, false, LATER);
    const r = await act("judge.apply", answer({ noteRewards: [{ eventId: `task:${data?.task.id}`, xp: 1, reason: "x" }] }), false, LATER);
    expect(!r.result.ok && r.result.error.code).toBe("bonus_and_rewards_too_high");
  });
});
