import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadAudit } from "../src/core/audit.js";
import { loadEvents } from "../src/core/event-log.js";
import { TOOL_USE_XP } from "../src/core/rules.js";
import { stateSchema } from "../src/core/state-schema.js";
import { ruleMatches } from "../src/core/tool-proof.js";
import { act, homeHas, makeFolder, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();
const T1 = new Date(2026, 11, 14, 12, 0, 0);
const T2 = new Date(2026, 11, 15, 12, 0, 0);
const T3 = new Date(2026, 11, 16, 12, 0, 0);

async function setup() {
  const alpha = makeFolder(box, "alpha");
  const beta = makeFolder(box, "beta");
  await act("project.track", { name: "Alpha", path: alpha });
  await act("project.track", { name: "Beta", path: beta });
  await act("tool.add", { id: "pocket-kit", name: "Pocket kit", home: "alpha", ruleFile: "kit/index.js" });
  return { alpha, beta };
}

const toolsOf = () => stateSchema.parse(readHomeJson(box, "state.json")).tools ?? [];
const toolEvents = async () => (await loadEvents()).filter((e) => e.kind === "tool_use_proven");
const sync = (now: Date) => act("sync.run", {}, false, now);
const put = (dir: string, rel: string, text: string) => {
  mkdirSync(join(dir, rel, ".."), { recursive: true });
  writeFileSync(join(dir, rel), text);
};

describe("tool commands", () => {
  it("adds, lists, shows, updates and removes a tool, with an audit line each time", async () => {
    await setup();
    expect(readHomeJson(box, "tools.json")).toMatchObject({ version: 1, tools: [{ id: "pocket-kit", home: "alpha", rule: { kind: "file", glob: "kit/index.js" }, uses: [] }] });
    const list = await act("tool.list");
    expect(list.exitCode).toBe(0);
    expect((await act("tool.show", { id: "pocket-kit" })).exitCode).toBe(0);
    const upd = await act("tool.update", { id: "pocket-kit", name: "Pocket kit 2", ruleText: "pocketKit", ruleIn: "src/**/*.ts" });
    expect(upd.exitCode).toBe(0);
    expect(readHomeJson(box, "tools.json")).toMatchObject({ tools: [{ name: "Pocket kit 2", rule: { kind: "text", text: "pocketKit", in: "src/**/*.ts" } }] });
    expect((await act("tool.remove", { id: "pocket-kit" })).exitCode).toBe(0);
    expect(readHomeJson(box, "tools.json")).toMatchObject({ tools: [] });
    const actions = (await loadAudit()).map((a) => a.action).filter((a) => a.startsWith("tool."));
    expect(actions).toEqual(["tool.add", "tool.update", "tool.remove"]);
  });

  it("changes nothing on a dry run", async () => {
    await setup();
    const before = JSON.stringify(readHomeJson(box, "tools.json"));
    const auditBefore = (await loadAudit()).length;
    for (const [name, input] of [
      ["tool.add", { id: "other", name: "Other", home: "alpha", ruleFile: "x" }],
      ["tool.update", { id: "pocket-kit", name: "New" }],
      ["tool.use", { id: "pocket-kit", project: "beta" }],
      ["tool.remove", { id: "pocket-kit" }],
    ] as const) {
      const r = await act(name, input, true);
      expect(r.exitCode, name).toBe(0);
    }
    expect(JSON.stringify(readHomeJson(box, "tools.json"))).toBe(before);
    expect((await loadAudit()).length).toBe(auditBefore);
  });

  it("refuses bad input with exit 1 and rule errors with exit 2", async () => {
    await setup();
    const inputErrors: Array<Record<string, unknown>> = [
      { id: "a", name: "A", home: "alpha" },
      { id: "a", name: "A", home: "alpha", ruleFile: "x", ruleText: "y" },
      { id: "a", name: "A", home: "alpha", ruleFile: "x", ruleIn: "y" },
      { id: "a", name: "A", home: "alpha", ruleFile: "../x" },
      { id: "a", name: "A", home: "alpha", ruleText: "t", ruleIn: "/etc/*" },
      { id: "Bad Id", name: "A", home: "alpha", ruleFile: "x" },
    ];
    for (const input of inputErrors) {
      const r = await act("tool.add", input);
      expect(r.exitCode, JSON.stringify(input)).toBe(1);
      expect(r.result.ok === false && r.result.error.code).toBe("invalid_input");
    }
    expect((await act("tool.use", { id: "pocket-kit" })).exitCode).toBe(1);
    expect((await act("tool.use", { id: "pocket-kit", project: "beta", name: "x" })).exitCode).toBe(1);
    expect((await act("tool.add", { id: "pocket-kit", name: "Dup", home: "alpha", ruleFile: "x" })).exitCode).toBe(2);
    expect((await act("tool.add", { id: "b", name: "B", home: "ghost", ruleFile: "x" })).exitCode).toBe(2);
    expect((await act("tool.show", { id: "ghost" })).exitCode).toBe(2);
    expect((await act("tool.update", { id: "pocket-kit" })).exitCode).toBe(2);
  });

  it("adds and removes uses; the home cannot use its own tool; a duplicate is refused", async () => {
    await setup();
    const home = await act("tool.use", { id: "pocket-kit", project: "alpha" });
    expect(home.exitCode).toBe(2);
    expect(home.result.ok === false && home.result.error.code).toBe("home_cannot_use");
    expect((await act("tool.use", { id: "pocket-kit", project: "beta" })).exitCode).toBe(0);
    const dup = await act("tool.use", { id: "pocket-kit", project: "beta" });
    expect(dup.exitCode).toBe(2);
    expect(dup.result.ok === false && dup.result.error.code).toBe("duplicate_use");
    expect((await act("tool.use", { id: "pocket-kit", project: "ghost" })).exitCode).toBe(2);
    expect((await act("tool.use", { id: "pocket-kit", name: "Gamma app" })).exitCode).toBe(0);
    expect((await act("tool.use", { id: "pocket-kit", name: " gamma APP " })).exitCode).toBe(2);
    expect((await act("tool.use", { id: "pocket-kit", name: "Gamma app", remove: "true" })).exitCode).toBe(0);
    expect((await act("tool.use", { id: "pocket-kit", name: "Gamma app", remove: "true" })).exitCode).toBe(2);
    expect(readHomeJson(box, "tools.json")).toMatchObject({ tools: [{ uses: [{ project: "beta", tracked: true }] }] });
  });
});

describe("proof rules", () => {
  it("file rule: exact path and glob", async () => {
    const { beta } = await setup();
    put(beta, "kit/index.js", "x");
    expect(await ruleMatches("beta", { kind: "file", glob: "kit/index.js" })).toBe(true);
    expect(await ruleMatches("beta", { kind: "file", glob: "kit/*.js" })).toBe(true);
    expect(await ruleMatches("beta", { kind: "file", glob: "**/index.{js,ts}" })).toBe(true);
    expect(await ruleMatches("beta", { kind: "file", glob: "kit/other.js" })).toBe(false);
    expect(await ruleMatches("beta", { kind: "file", glob: "lib/*.js" })).toBe(false);
  });

  it("text rule: default files, the in glob, and skipped folders", async () => {
    const { beta } = await setup();
    put(beta, "src/app.ts", "import { pocketKit } from 'x';");
    put(beta, "node_modules/dep/src/a.ts", "secretMarker");
    put(beta, "notes/other.txt", "hiddenMarker");
    expect(await ruleMatches("beta", { kind: "text", text: "pocketKit" })).toBe(true);
    expect(await ruleMatches("beta", { kind: "text", text: "pocketKit", in: "docs/**/*.md" })).toBe(false);
    expect(await ruleMatches("beta", { kind: "text", text: "pocketKit", in: "src/*.ts" })).toBe(true);
    expect(await ruleMatches("beta", { kind: "text", text: "secretMarker" })).toBe(false);
    expect(await ruleMatches("beta", { kind: "text", text: "hiddenMarker" })).toBe(false);
    expect(await ruleMatches("beta", { kind: "text", text: "hiddenMarker", in: "notes/*.txt" })).toBe(true);
    put(beta, "README.md", "uses pocketKit too");
    expect(await ruleMatches("beta", { kind: "text", text: "uses pocketKit too" })).toBe(true);
  });

  it("skips a file over 1 MB", async () => {
    const { beta } = await setup();
    put(beta, "src/big.ts", `needle${"x".repeat(1_000_100)}`);
    expect(await ruleMatches("beta", { kind: "text", text: "needle" })).toBe(false);
  });

  it("the path guard stops a rule with .. from reading outside the project", async () => {
    const { alpha, beta } = await setup();
    put(alpha, "kit/index.js", "x");
    put(beta, "inner.txt", "x");
    expect(await ruleMatches("beta", { kind: "file", glob: "../alpha/kit/index.js" })).toBe(false);
    expect(await ruleMatches("beta", { kind: "file", glob: "../alpha/kit/*.js" })).toBe(false);
    expect(await ruleMatches("beta", { kind: "text", text: "x", in: "../alpha/kit/*.js" })).toBe(false);
  });
});

describe("proof check and reward in the sync", () => {
  it("gives the home project XP once over three syncs", async () => {
    const { beta } = await setup();
    await act("tool.use", { id: "pocket-kit", project: "beta" });
    put(beta, "kit/index.js", "x");
    await sync(T1);
    await sync(T2);
    await sync(T3);
    const events = await toolEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: "tool_use:pocket-kit:beta", projectId: "alpha", kind: "tool_use_proven" });
    const state = stateSchema.parse(readHomeJson(box, "state.json"));
    expect(state.projects.find((p) => p.id === "alpha")?.xp).toBe(TOOL_USE_XP);
    expect(state.projects.find((p) => p.id === "beta")?.xp).toBe(0);
    expect(state.projects.find((p) => p.id === "alpha")?.stats?.ship).toBe(3);
    expect(toolsOf()).toEqual([
      { id: "pocket-kit", name: "Pocket kit", home: "alpha", level: 1, uses: [{ project: "beta", tracked: true, proven: true, lost: false, provenAt: T1.toISOString() }] },
    ]);
  });

  it("gives nothing without proof", async () => {
    await setup();
    await act("tool.use", { id: "pocket-kit", project: "beta" });
    await sync(T1);
    expect(await toolEvents()).toHaveLength(0);
    expect(toolsOf()[0]).toMatchObject({ level: 0, uses: [{ project: "beta", proven: false, lost: false }] });
    expect(toolsOf()[0]?.uses[0]).not.toHaveProperty("provenAt");
  });

  it("keeps the level and gives no second XP when a proof is lost and found again", async () => {
    const { beta } = await setup();
    await act("tool.use", { id: "pocket-kit", project: "beta" });
    put(beta, "kit/index.js", "x");
    await sync(T1);
    const { rmSync } = await import("node:fs");
    rmSync(join(beta, "kit"), { recursive: true });
    await sync(T2);
    expect(toolsOf()[0]).toMatchObject({ level: 1, uses: [{ proven: true, lost: true, provenAt: T1.toISOString() }] });
    put(beta, "kit/index.js", "x");
    await sync(T3);
    expect(toolsOf()[0]).toMatchObject({ level: 1, uses: [{ proven: true, lost: false }] });
    expect(await toolEvents()).toHaveLength(1);
  });

  it("never checks a use that is not tracked", async () => {
    const { beta } = await setup();
    put(beta, "kit/index.js", "x");
    await act("tool.use", { id: "pocket-kit", name: "Gamma app" });
    await sync(T1);
    expect(await toolEvents()).toHaveLength(0);
    expect(toolsOf()[0]).toMatchObject({ level: 0, uses: [{ name: "Gamma app", tracked: false, proven: false, lost: false }] });
  });

  it("a dry-run sync saves no proof, and the state has no tools block without tools", async () => {
    const { beta } = await setup();
    await act("tool.use", { id: "pocket-kit", project: "beta" });
    put(beta, "kit/index.js", "x");
    await act("sync.run", {}, true, T1);
    expect(homeHas(box, "tool-proofs.json")).toBe(false);
    await act("tool.remove", { id: "pocket-kit" });
    await sync(T2);
    expect(stateSchema.parse(readHomeJson(box, "state.json")).tools).toBeUndefined();
  });
});
