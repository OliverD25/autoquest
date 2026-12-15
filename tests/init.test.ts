import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stateSchema } from "../src/core/state-schema.js";
import { runCli } from "../src/doors/cli.js";
import { act, commit, git, homeHas, makeFolder, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();
const NOW = new Date(2026, 11, 14, 12, 0, 0);

function gitFolder(name: string) {
  const dir = makeFolder(box, name);
  git(dir, ["init", "-q", "-b", "main"]);
  writeFileSync(join(dir, "README.md"), "x\n");
  commit(dir, "a.txt", "1\n", "Add a", "2026-12-10T12:00:00Z");
  return dir;
}

type InitData = {
  dataHome: string;
  project: { id: string; name: string; path: string; group: string };
  alreadyTracked: boolean;
  player: { level: number; xp: number } | null;
  next: string[];
};
const initData = (r: Awaited<ReturnType<typeof act>>) => (r.result.ok ? r.result.data : null) as InitData;

describe("app.init", () => {
  it("makes the data home, tracks the folder, syncs, and names the next two commands", async () => {
    const dir = gitFolder("my-site");
    const { result, exitCode } = await act("app.init", { project: dir }, false, NOW);
    expect(exitCode).toBe(0);
    expect(result.ok).toBe(true);
    const data = initData({ result, exitCode });
    expect(data).toMatchObject({
      dataHome: box.home,
      project: { id: "my-site", name: "my-site", group: "software" },
      alreadyTracked: false,
      next: ["autoquest serve", "http://127.0.0.1:8090"],
    });
    expect(data.player?.level).toBeGreaterThanOrEqual(0);
    for (const file of ["groups.json", "rules.json", "tracked.json", "state.json", "audit.jsonl"]) expect(homeHas(box, file), file).toBe(true);
    const state = stateSchema.parse(readHomeJson(box, "state.json"));
    expect(state.projects.map((p) => p.id)).toEqual(["my-site"]);
    expect(state.groups.map((g) => g.id)).toEqual(["software", "health", "life"]);
    expect(state.player.xp).toBe(data.player?.xp);
    const lines = readFileSync(join(box.home, "audit.jsonl"), "utf8").trim().split("\n");
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] as string)).toMatchObject({ action: "app.init", changes: { project: "my-site", alreadyTracked: false } });
  });

  it("uses --name, and a second run says it is tracked already and gives the same shape", async () => {
    const dir = gitFolder("folder-name");
    const first = await act("app.init", { project: dir, name: "Made Up Shop" }, false, NOW);
    const second = await act("app.init", { project: dir, name: "Made Up Shop" }, false, NOW);
    expect(second.exitCode).toBe(0);
    const a = initData(first);
    const b = initData(second);
    expect(a.project.id).toBe("made-up-shop");
    expect(a.alreadyTracked).toBe(false);
    expect(b.alreadyTracked).toBe(true);
    expect(Object.keys(b)).toEqual(Object.keys(a));
    expect(b.project).toEqual(a.project);
    expect(b.player).toEqual(a.player);
    expect((readHomeJson(box, "tracked.json") as { projects: unknown[] }).projects).toHaveLength(1);
  });

  it("a dry run writes nothing, not even the data home", async () => {
    const dir = gitFolder("dry-site");
    const { result, exitCode } = await act("app.init", { project: dir }, true, NOW);
    expect(exitCode).toBe(0);
    expect(result.ok && result.dry_run).toBe(true);
    expect(result.ok && result.changes.map((c) => c.entity)).toEqual(["data-home", "project"]);
    expect(initData({ result, exitCode }).player).toBeNull();
    expect(homeHas(box, "tracked.json")).toBe(false);
    expect(homeHas(box, "audit.jsonl")).toBe(false);
  });

  it("refuses a missing folder and a folder that is not a git repository, with a clear code", async () => {
    const plain = makeFolder(box, "not-git");
    const notGit = await act("app.init", { project: plain }, false, NOW);
    expect(notGit.exitCode).toBe(2);
    expect(!notGit.result.ok && notGit.result.error.code).toBe("not_a_git_repo");
    const missing = await act("app.init", { project: join(box.work, "nope") }, false, NOW);
    expect(missing.exitCode).toBe(2);
    expect(!missing.result.ok && missing.result.error.code).toBe("path_not_a_directory");
    expect(homeHas(box, "tracked.json")).toBe(false);
  });

  it("works from the command line as `init --project`", async () => {
    const dir = gitFolder("cli-site");
    const out: string[] = [];
    const code = await runCli(["init", "--project", dir, "--json"], { write: (s) => out.push(s), json: true });
    expect(code).toBe(0);
    expect(JSON.parse(out.join("\n"))).toMatchObject({ ok: true, action: "app.init", data: { project: { id: "cli-site" } } });
  });

  it("prints four short lines for a person, and keeps --json unchanged", async () => {
    const dir = gitFolder("human-site");
    const out: string[] = [];
    expect(await runCli(["init", "--project", dir], { write: (s) => out.push(s), json: false })).toBe(0);
    const lines = out.join("\n").split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(`Data home: ${box.home}`);
    expect(lines[1]).toMatch(/^Tracking human-site \(level \d+, \d+ XP\)$/);
    expect(lines.slice(2)).toEqual(["Next: autoquest serve", "Then open http://127.0.0.1:8090"]);
  });
});

