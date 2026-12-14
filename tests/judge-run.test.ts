import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { appendEvents } from "../src/core/event-log.js";
import type { EventKind, GameEvent } from "../src/core/events.js";
import type { GameState } from "../src/core/state-schema.js";
import { extractJsonObject } from "../src/judge/runner.js";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();
const NOW = new Date(2026, 11, 20, 12, 0, 0);
const DAY = "2026-12-18";

afterEach(() => {
  delete process.env.AUTOQUEST_CLAUDE_BIN;
});

const ev = (id: string, kind: EventKind): GameEvent => ({
  id,
  projectId: "demo-app",
  kind,
  at: new Date(2026, 11, 18, 10, 0, 0).toISOString(),
  title: `${kind} ${id}`,
  data: {},
});

// Rule XP of the day: 2 merges (80) + 4 commits (20) = 100, so the bonus limit is 25.
async function seed() {
  mkdirSync(box.home, { recursive: true });
  writeFileSync(join(box.home, "rules.json"), JSON.stringify({ fairRulesFrom: "2000-01-01" }));
  await act("project.track", { name: "Demo App", path: box.work, kind: "plain" }, false, NOW);
  await appendEvents([ev("m1", "merge"), ev("m2", "merge"), ev("c1", "commit"), ev("c2", "commit"), ev("c3", "commit"), ev("c4", "commit")]);
}

const goodAnswer = {
  recap: "The demo app got merged twice. Steady work.",
  questNames: [{ eventId: "m1", name: "The Great Merge" }],
  bonus: { xp: 10, reason: "Good focus" },
  farming: [],
};

/** A fake judge: a Node script that records its arguments and stdin, then prints what the test asks. */
function fakeJudge(body: string): { log: string } {
  const dir = mkdtempSync(join(tmpdir(), "autoquest-fake-judge-"));
  const log = join(dir, "log.json");
  const script = join(dir, "fake.mjs");
  writeFileSync(
    script,
    `import { writeFileSync } from "node:fs";
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", async () => {
  writeFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), input }));
  ${body}
});
`,
  );
  process.env.AUTOQUEST_CLAUDE_BIN = script;
  return { log };
}

const print = (text: string) => `process.stdout.write(${JSON.stringify(text)});`;
const run = (input: Record<string, unknown> = {}, dry = false) => act("judge.run", { day: DAY, ...input }, dry, NOW);
const code = (r: Awaited<ReturnType<typeof run>>) => (r.result.ok ? null : r.result.error.code);

describe("judge.run", () => {
  it("applies a good answer and shows it in the state, with the right command line", async () => {
    await seed();
    const fake = fakeJudge(print(JSON.stringify(goodAnswer)));
    const r = await run({ model: "opus" });
    expect(r.exitCode).toBe(0);
    expect(r.result.ok && r.result.data).toMatchObject({ day: DAY, ran: true, bonus: { xp: 10 } });
    const seen = JSON.parse(readFileSync(fake.log, "utf8")) as { args: string[]; cwd: string; input: string };
    expect(seen.args).toEqual(["-p", "--model", "opus", "--output-format", "text", "--no-session-persistence", "--tools", ""]);
    expect(seen.cwd).not.toContain("work");
    expect(seen.input).toContain("You are the judge of AutoQuest");
    expect(seen.input).toContain('"maxBonus": 25');
    expect(seen.input).toContain("Answer with one JSON object and nothing else.");
    await act("sync.run", {}, false, NOW);
    const state = readHomeJson(box, "state.json") as GameState;
    expect(state.judge).toMatchObject({ lastDay: DAY, bonus: 10 });
    expect(state.log.find((l) => l.title === "merge m1")?.questName).toBe("The Great Merge");
  });

  it("parses an answer wrapped in text or a code fence", async () => {
    await seed();
    fakeJudge(print("Here is my verdict:\n```json\n" + JSON.stringify(goodAnswer, null, 2) + "\n```\nHope it helps {not json}."));
    expect((await run()).exitCode).toBe(0);
    expect(homeHas(box, "judgements.json")).toBe(true);
  });

  it("refuses a bonus over the limit and stores nothing", async () => {
    await seed();
    fakeJudge(print(JSON.stringify({ ...goodAnswer, bonus: { xp: 26, reason: "too much" } })));
    const r = await run();
    expect(code(r)).toBe("bonus_too_high");
    expect(homeHas(box, "judgements.json")).toBe(false);
  });

  it("fails with the validation message when the answer has the wrong shape", async () => {
    await seed();
    fakeJudge(print(JSON.stringify({ ...goodAnswer, recap: "" })));
    const r = await run();
    expect(code(r)).toBe("judge_answer_invalid");
    expect(!r.result.ok && r.result.error.message).toContain("recap");
    expect(homeHas(box, "judgements.json")).toBe(false);
  });

  it("fails when the output has no JSON object", async () => {
    await seed();
    fakeJudge(print("I could not decide."));
    expect(code(await run())).toBe("judge_no_json");
    expect(homeHas(box, "judgements.json")).toBe(false);
  });

  it("fails on a non-zero exit", async () => {
    await seed();
    fakeJudge(`process.stderr.write("boom"); process.exit(3);`);
    const r = await run();
    expect(code(r)).toBe("judge_program_failed");
    expect(!r.result.ok && r.result.error.message).toContain("boom");
  });

  it("stops a judge that takes too long", async () => {
    await seed();
    fakeJudge(`await new Promise((r) => setTimeout(r, 20000));`);
    const started = Date.now();
    const r = await run({ timeoutSeconds: 1 });
    expect(code(r)).toBe("judge_timeout");
    expect(Date.now() - started).toBeLessThan(10000);
  });

  it("fails when the program is missing", async () => {
    await seed();
    process.env.AUTOQUEST_CLAUDE_BIN = join(box.work, "no-such-judge-program");
    expect(code(await run())).toBe("judge_program_missing");
  });

  it("does not start the program for a day with no events", async () => {
    await seed();
    const fake = fakeJudge(print("{}"));
    const r = await act("judge.run", { day: "2026-12-10" }, false, NOW);
    expect(r.exitCode).toBe(0);
    expect(r.result.ok && r.result.data).toMatchObject({ ran: false });
    expect(() => readFileSync(fake.log)).toThrow();
  });

  it("builds the prompt on a dry run and starts nothing", async () => {
    await seed();
    const fake = fakeJudge(print(JSON.stringify(goodAnswer)));
    const r = await run({}, true);
    expect(r.result.ok && r.result.dry_run).toBe(true);
    expect(r.result.ok && r.result.data).toMatchObject({ ran: false, packet: { events: 6, ruleXp: 100, maxBonus: 25 } });
    expect(() => readFileSync(fake.log)).toThrow();
    expect(homeHas(box, "judgements.json")).toBe(false);
  });

  it("refuses a day that is already judged unless replace is set", async () => {
    await seed();
    fakeJudge(print(JSON.stringify(goodAnswer)));
    await run();
    expect(code(await run())).toBe("already_judged");
    fakeJudge(print(JSON.stringify({ ...goodAnswer, recap: "Second opinion." })));
    expect((await run({ replace: true })).exitCode).toBe(0);
  });

  it("does not hold the data lock while the judge program runs", async () => {
    await seed();
    fakeJudge(`await new Promise((r) => setTimeout(r, 1500)); ${print(JSON.stringify(goodAnswer))}`);
    const pending = run();
    await new Promise((r) => setTimeout(r, 300));
    expect((await act("group.add", { name: "Meanwhile" }, false, NOW)).exitCode).toBe(0);
    expect((await pending).exitCode).toBe(0);
  });
});

describe("extractJsonObject", () => {
  it("finds the first object, skips braces in strings, and gives null when there is none", () => {
    expect(extractJsonObject('x {"a":"}{"} y')).toEqual({ a: "}{" });
    expect(extractJsonObject("no json {here")).toBeNull();
    expect(extractJsonObject("[1,2]")).toBeNull();
  });
});
