import { describe, expect, it } from "vitest";
import type { Command } from "commander";
import { z } from "zod";
import { cliPathOf } from "../src/core/cli-names.js";
import { defineAction } from "../src/core/action.js";
import { buildProgram, runCli } from "../src/doors/cli.js";
import { registry } from "../src/core/registry.js";
import { RuleError } from "../src/core/result.js";
import { runAction } from "../src/core/run.js";

import { useSandbox } from "./helpers.js";

useSandbox();

const saved: string[] = [];

const fakeWrite = defineAction({
  name: "demo.write",
  description: "Demo action that saves a value",
  input: z.object({ value: z.string().describe("a value") }),
  risk: "low",
  changesData: true,
  handler(input) {
    if (input.value === "bad") throw new RuleError("bad_value", "refused");
    return {
      changes: [{ entity: "demo", id: "d1", field: "value", from: null, to: input.value }],
      commit: () => void saved.push(input.value),
    };
  },
});

const fakeRead = defineAction({
  name: "demo.read",
  description: "Demo action that reads",
  input: z.object({}),
  risk: "low",
  changesData: false,
  handler: () => ({ changes: [], data: { n: 1 } }),
});

function run(argv: string[]) {
  const out: string[] = [];
  let exit = 0;
  const program = buildProgram({ write: (s) => out.push(s), json: true }, (n) => (exit = n), [fakeWrite, fakeRead]);
  program.exitOverride();
  program.commands.forEach((c) => c.commands.forEach((s) => s.exitOverride()));
  return program.parseAsync(argv, { from: "user" }).then(() => ({ out: out.join("\n"), exit }));
}

describe("registry and CLI door", () => {
  it("makes every registry entry reachable as a CLI subcommand", async () => {
    for (const entry of registry) {
      const out: string[] = [];
      const program = buildProgram({ write: (s) => out.push(s), json: true }, () => {});
      let cmd: Command | undefined = program;
      for (const word of cliPathOf(entry)) cmd = cmd?.commands.find((c) => c.name() === word);
      expect(cmd, entry.name).toBeDefined();
      expect(cmd?.options.some((o) => o.long === "--dry-run")).toBe(entry.changesData);
      expect(cmd?.options.some((o) => o.long === "--json")).toBe(true);
    }
  });

  it("registry names follow noun.verb and are unique", () => {
    const names = registry.map((e) => e.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[a-z]+\.[a-z]+$/);
  });

  it("prints the one JSON shape on success", async () => {
    saved.length = 0;
    const { out, exit } = await run(["demo", "write", "--value", "x"]);
    expect(exit).toBe(0);
    expect(JSON.parse(out)).toEqual({
      ok: true,
      action: "demo.write",
      dry_run: false,
      changes: [{ entity: "demo", id: "d1", field: "value", from: null, to: "x" }],
      data: {},
      audit_id: expect.stringMatching(/^a_\d{8}_0001$/),
      exception_id: null,
    });
    expect(saved).toEqual(["x"]);
  });

  it("--dry-run returns the same shape and saves nothing", async () => {
    saved.length = 0;
    const { out, exit } = await run(["demo", "write", "--value", "x", "--dry-run"]);
    const result = JSON.parse(out);
    expect(exit).toBe(0);
    expect(result.dry_run).toBe(true);
    expect(result.changes).toHaveLength(1);
    expect(saved).toEqual([]);
  });

  it("exit 2 for a refusal, exit 1 for bad input", async () => {
    const refused = await run(["demo", "write", "--value", "bad"]);
    expect(refused.exit).toBe(2);
    expect(JSON.parse(refused.out)).toEqual({
      ok: false,
      action: "demo.write",
      error: { code: "bad_value", message: "refused" },
    });
    const invalid = await run(["demo", "write"]);
    expect(invalid.exit).toBe(1);
    expect(JSON.parse(invalid.out).error.code).toBe("invalid_input");
  });

  it("read-only actions do not take --dry-run", async () => {
    const result = await runAction(fakeRead, {}, { dryRun: true, door: "test" });
    expect(result.result.ok && result.result.dry_run).toBe(false);
  });

  it("--help lists the commands", async () => {
    const out: string[] = [];
    const code = await runCli(["--help"], { write: (s) => out.push(s), json: true });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("autoquest");
  });
});
