import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { registry } from "../src/core/registry.js";
import { runCli } from "../src/doors/cli.js";
import { act, homeHas, useSandbox } from "./helpers.js";

const box = useSandbox();
const NOW = new Date(2026, 11, 14, 12, 0, 0);

const auditLines = () =>
  homeHas(box, "audit.jsonl")
    ? readFileSync(join(box.home, "audit.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l))
    : [];

const cli = async (argv: string[]) => {
  const out: string[] = [];
  const code = await runCli(argv, { write: (s) => out.push(s), json: true });
  return { code, json: JSON.parse(out.join("\n")) };
};

describe("registry rules", () => {
  it("every entry has a description and a risk", () => {
    for (const e of registry) {
      expect(e.description.trim(), e.name).not.toBe("");
      expect(["low", "medium", "high"], e.name).toContain(e.risk);
    }
  });
});

describe("audit log", () => {
  const steps: Array<[string, Record<string, unknown>]> = [
    ["group.add", { name: "Travel" }],
    ["project.track", { name: "Kitchen", group: "life" }],
    ["project.update", { id: "kitchen", name: "Kitchen reno" }],
    ["project.track", { name: "Alpha", group: "life" }],
    ["project.track", { name: "Beta", group: "life" }],
    ["project.priority", { id: "alpha", on: true }],
    ["bounty.rate", { project: "alpha", number: 4, value: 5, reason: "the release waits for it" }],
    ["bounty.today", {}],
    ["tool.add", { id: "pocket-kit", name: "Pocket kit", home: "alpha", ruleFile: "kit/index.js" }],
    ["tool.update", { id: "pocket-kit", name: "Pocket kit 2" }],
    ["tool.use", { id: "pocket-kit", project: "beta" }],
    ["tool.remove", { id: "pocket-kit" }],
    ["task.add", { title: "A" }],
    ["task.update", { id: "t1", title: "A2" }],
    ["task.done", { id: "t1" }],
    ["task.add", { title: "B" }],
    ["task.drop", { id: "t2" }],
    ["group.update", { id: "travel", grows: "tree" }],
    ["group.rename", { id: "travel", name: "Trips" }],
    ["character.choose", { figure: "robot" }],
    ["win.log", { title: "Did a thing", minutes: 15 }],
    ["judge.apply", { day: "2026-12-13", recap: "A quiet day", questNames: [], bonus: { xp: 0, reason: "nothing to reward" }, farming: [] }],
    ["judge.run", { day: "2026-12-12" }],
    ["sync.run", {}],
    ["project.untrack", { id: "kitchen" }],
    ["group.remove", { id: "travel" }],
  ];

  it("covers every action that changes data", () => {
    const covered = new Set(steps.map(([n]) => n));
    // nudge.run sends a message, so tests/nudge.test.ts covers its audit line with a fake sender.
    // app.init needs a real git folder, so tests/init.test.ts covers its audit line.
    for (const e of registry.filter((r) => r.changesData && r.name !== "nudge.run" && r.name !== "app.init")) expect(covered.has(e.name), e.name).toBe(true);
  });

  it("a real run writes exactly one audit line and a dry run none", async () => {
    process.env.AUTOQUEST_ACTOR = "agent:test";
    // bounty.rate needs a bounty; a sync makes them only from a code project's files, so one is written here.
    mkdirSync(box.home, { recursive: true });
    const rating = { value: 3, minutes: 5, reason: "rule: start 3", key: false, by: "rule", at: NOW.toISOString() };
    const bounty = { project: "alpha", number: 4, title: "Made-up task", kind: "click", state: "Ready", waiting: false, added: "2026-12-10", firstSeen: NOW.toISOString(), steps: "", why: "", doneWhen: "", rating, status: "open" };
    writeFileSync(join(box.home, "bounties.json"), JSON.stringify({ version: 1, bounties: [bounty], combo: null, today: null }));
    try {
      let expected = 0;
      for (const [name, input] of steps) {
        const dry = await act(name, input, true, NOW);
        expect(dry.exitCode, name).toBe(0);
        expect(dry.result.ok && dry.result.audit_id, name).toBeNull();
        expect(auditLines(), name).toHaveLength(expected);
        const real = await act(name, input, false, NOW);
        expect(real.exitCode, name).toBe(0);
        expected++;
        const lines = auditLines();
        expect(lines, name).toHaveLength(expected);
        expect(lines.at(-1)).toMatchObject({ action: name, actor: "agent:test", door: "test", inputs: expect.any(Object) });
        expect(real.result.ok && real.result.audit_id).toBe(lines.at(-1).id);
      }
      expect(auditLines()[0].id).toBe("a_20261214_0001");
      expect(auditLines().at(-1).id).toBe(`a_20261214_${String(steps.length).padStart(4, "0")}`);
    } finally {
      delete process.env.AUTOQUEST_ACTOR;
    }
  });

  it("uses user:local without AUTOQUEST_ACTOR, and stores counts for sync.run", async () => {
    delete process.env.AUTOQUEST_ACTOR;
    await act("sync.run", {}, false, NOW);
    expect(auditLines()[0]).toMatchObject({ actor: "user:local", changes: { newEvents: 0, xpGained: 0, stateChanged: true, skipped: 0 } });
  });

  it("refused and failed runs write nothing", async () => {
    await act("group.add", { name: "Travel" }, false, NOW);
    expect((await act("group.add", { name: "Travel" }, false, NOW)).exitCode).toBe(2);
    expect((await act("group.add", {}, false, NOW)).exitCode).toBe(1);
    expect(auditLines()).toHaveLength(1);
  });

  it("numbers a new day from 0001 again", async () => {
    await act("group.add", { name: "One" }, false, NOW);
    await act("group.add", { name: "Two" }, false, new Date(2026, 11, 15, 9, 0, 0));
    expect(auditLines().map((l) => l.id)).toEqual(["a_20261214_0001", "a_20261215_0001"]);
  });

  it("the CLI door writes door cli, and audit.list shows the newest first with a limit", async () => {
    await cli(["group", "add", "--name", "One"]);
    await cli(["group", "add", "--name", "Two"]);
    await cli(["group", "add", "--name", "Three"]);
    expect(auditLines()[0].door).toBe("cli");
    const list = await cli(["audit", "list", "--limit", "2"]);
    expect(list.json.data.entries.map((e: { inputs: { name: string } }) => e.inputs.name)).toEqual(["Three", "Two"]);
    expect((await cli(["audit", "list"])).json.data.entries).toHaveLength(3);
    expect(homeHas(box, "audit.jsonl")).toBe(true);
  });
});

describe("describe", () => {
  it("lists the groups and commands from the registry", async () => {
    const { code, json } = await cli(["describe"]);
    expect(code).toBe(0);
    expect(json.data).toMatchObject({ app: "autoquest", next: "describe <command> for details" });
    const names = json.data.groups.flatMap((g: { commands: Array<{ name: string }> }) => g.commands.map((c) => c.name));
    expect(names).toHaveLength(registry.length);
    expect(names).toContain("project track");
    expect(names).toContain("describe");
    expect(json.data.groups[0].commands[0]).toMatchObject({ summary: expect.any(String), risk: expect.any(String) });
  });

  it("describes one command, with the command as an argument or an option", async () => {
    const byArg = await cli(["describe", "project track"]);
    expect(byArg.code).toBe(0);
    const d = byArg.json.data;
    expect(d).toMatchObject({ name: "project track", risk: "low", changesData: true });
    expect(d.inputs.name).toMatchObject({ type: "string", required: true });
    expect(d.inputs.path).toMatchObject({ required: false });
    expect(d.cli).toBe(
      "autoquest project track --name <name> [--path <path>] [--group <group>] [--grows <grows>] [--roadmap-board <roadmap-board>] [--notion-desk <notion-desk>] [--chat <chat>] [--repo <repo>] [--dry-run]",
    );
    const byOption = await cli(["describe", "--command", "task.add"]);
    expect(byOption.json.data.name).toBe("task add");
    expect(byOption.json.data.inputs.lane.type).toBe("now | next");
    expect(byOption.json.data.inputs.minutes.type).toMatch(/number|integer/);
  });

  it("refuses an unknown command with exit 2", async () => {
    const r = await cli(["describe", "nope now"]);
    expect(r.code).toBe(2);
    expect(r.json.error.code).toBe("unknown_command");
  });
});
