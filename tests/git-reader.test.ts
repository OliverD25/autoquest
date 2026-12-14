import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readGitEvents } from "../src/readers/git.js";
import { act, commit, git, makeFolder, useSandbox, type Sandbox } from "./helpers.js";

const box = useSandbox();

async function fixtureRepo(b: Sandbox) {
  const dir = makeFolder(b, "demo-shop");
  git(dir, ["init", "-q", "-b", "main"]);
  commit(dir, "a.txt", "1\n2\n3\n", "Add a", "2026-01-01T10:00:00Z");
  commit(dir, "b.txt", "x\n", "Add b", "2026-01-02T10:00:00Z");
  git(dir, ["checkout", "-q", "-b", "feature"]);
  commit(dir, "c.txt", "c\n", "Add c on feature", "2026-01-03T10:00:00Z");
  git(dir, ["checkout", "-q", "main"]);
  commit(dir, "d.txt", "d\n", "Add d", "2026-01-04T10:00:00Z");
  git(dir, ["merge", "-q", "--no-ff", "feature", "-m", "Merge feature"], "2026-01-05T10:00:00Z");
  await act("project.track", { name: "Demo Shop", path: dir });
  return dir;
}

describe("git reader", () => {
  it("returns commits and merges, oldest first, with stable ids and no author data", async () => {
    await fixtureRepo(box);
    const events = await readGitEvents("demo-shop", "2025-12-01T00:00:00Z");
    expect(events.map((e) => e.title)).toEqual(["Add a", "Add b", "Add c on feature", "Add d", "Merge feature"]);
    expect(events.map((e) => e.kind)).toEqual(["commit", "commit", "commit", "commit", "merge"]);
    expect(events[0]?.id).toMatch(/^git:demo-shop:[0-9a-f]{40}$/);
    expect(events[0]?.data).toMatchObject({ subject: "Add a", filesChanged: 1, insertions: 3, deletions: 0 });
    expect(events[0]?.at).toBe("2026-01-01T10:00:00.000Z");
    expect(JSON.stringify(events)).not.toMatch(/Test Person|example\.test/);
    const again = await readGitEvents("demo-shop", "2025-12-01T00:00:00Z");
    expect(again.map((e) => e.id)).toEqual(events.map((e) => e.id));
  });

  it("filters by the since time", async () => {
    await fixtureRepo(box);
    const events = await readGitEvents("demo-shop", "2026-01-03T12:00:00Z");
    expect(events.map((e) => e.title)).toEqual(["Add d", "Merge feature"]);
  });

  it("uses the last 30 days when since is null", async () => {
    await fixtureRepo(box);
    expect(await readGitEvents("demo-shop", null)).toEqual([]);
  });

  it("gives an empty list for a folder that is not a git repo", async () => {
    const dir = makeFolder(box, "plain-folder");
    await act("project.track", { name: "Plain Folder", path: dir });
    expect(await readGitEvents("plain-folder", null)).toEqual([]);
  });

  it("gives an empty list for a repo with no commits", async () => {
    const dir = makeFolder(box, "empty-repo");
    git(dir, ["init", "-q", "-b", "main"]);
    await act("project.track", { name: "Empty Repo", path: dir });
    expect(await readGitEvents("empty-repo", null)).toEqual([]);
  });
});

describe("git reader: size and plan-only", () => {
  it("reads changed lines and marks commits that touch only plan documents", async () => {
    const dir = makeFolder(box, "demo-plan");
    git(dir, ["init", "-q", "-b", "main"]);
    mkdirSync(join(dir, "docs", "goal-plans"), { recursive: true });
    commit(dir, "code.ts", "a\nb\nc\n", "Code", "2026-01-01T10:00:00Z");
    commit(dir, "docs/roadmap.md", "x\ny\n", "Roadmap", "2026-01-02T10:00:00Z");
    commit(dir, "docs/goal-plans/G1.md", "g\n", "Goal plan", "2026-01-03T10:00:00Z");
    writeFileSync(join(dir, "docs", "roadmap-history.md"), "h\n");
    writeFileSync(join(dir, "notes.md"), "n\n");
    git(dir, ["add", "."]);
    git(dir, ["commit", "-q", "-m", "Mixed"], "2026-01-04T10:00:00Z");
    await act("project.track", { name: "Demo Plan", path: dir });
    const events = await readGitEvents("demo-plan", "2025-12-01T00:00:00Z");
    expect(events.map((e) => [e.data.changedLines, e.data.planOnly])).toEqual([
      [3, false],
      [2, true],
      [1, true],
      [2, false],
    ]);
  });
});
