import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countByRule, formatHit, scanRepo } from "../scripts/check-no-personal-data.js";
import { commit, git } from "./helpers.js";

function repoWith(files: Record<string, string>, privateHome: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), "autoquest-scan-"));
  const repo = join(root, "repo");
  const home = join(root, "home");
  mkdirSync(repo);
  mkdirSync(home);
  git(repo, ["init", "-q", "-b", "main"]);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(repo, name), text);
  for (const [name, text] of Object.entries(privateHome)) writeFileSync(join(home, name), text);
  git(repo, ["add", "."]);
  return { repo, home };
}

const reasons = (hits: ReturnType<typeof scanRepo>) => hits.map((h) => `${h.file}:${h.line}:${h.reason}`);

describe("personal data check", () => {
  it("passes a clean repo, with made-up names, example emails and the Claude co-author address", () => {
    const { repo, home } = repoWith({
      "a.md": "Hello demo-shop.\nCo-Authored-By: Claude <noreply@anthropic.com>\nmail me at test@example.test\nAUTOQUEST_HOME=~/data\nC:" + "\\Users\\<name>\\x\n",
    });
    expect(scanRepo(repo, home)).toEqual([]);
  });

  it("fails on user folder paths, other emails and AUTOQUEST_HOME with an absolute path", () => {
    const win = "C:" + "\\Users\\Alice\\work";
    const { repo, home } = repoWith({
      "a.md": `fine\npath ${win}\n`,
      "b.txt": "see /Us" + "ers/bob/code and /ho" + "me/carol/code\n",
      "c.txt": "write to alice@" + "mail.test now\n",
      "d.sh": "export AUTOQUEST_HOME" + "=/srv/data\n",
    });
    expect(reasons(scanRepo(repo, home)).sort()).toEqual([
      "a.md:2:a Windows user folder path",
      "b.txt:1:a Linux home folder path",
      "b.txt:1:a macOS user folder path",
      "c.txt:1:an email address",
      "d.sh:1:AUTOQUEST_HOME set to an absolute path",
    ]);
  });

  it("fails on a term from the private file, and skips the lock file and binary files", () => {
    const { repo, home } = repoWith(
      { "a.md": "line one\nthe Secret Garden app\n", "pnpm-lock.yaml": "secret garden\n", "bin.dat": "secret garden\0" },
      { "private-terms.txt": "# names\n\nsecret garden\n" },
    );
    expect(reasons(scanRepo(repo, home))).toEqual(["a.md:2:a term from private-terms.txt"]);
  });

  it("fails on a tracked project name (whole word, 4+ letters) and path from tracked.json", () => {
    const tracked = { version: 1, projects: [{ id: "x", name: "Moonbase", path: "/data/work/moonbase-app" }, { id: "y", name: "abc", path: "" }] };
    const { repo, home } = repoWith(
      { "a.md": "Moonbase is here\nMoonbaseX is not the same word\nabc is short\nsee /data/work/moonbase-app/docs\n" },
      { "tracked.json": JSON.stringify(tracked) },
    );
    expect(reasons(scanRepo(repo, home))).toEqual([
      "a.md:1:the name of a tracked project",
      "a.md:4:the name of a tracked project",
      "a.md:4:the path of a tracked project",
    ]);
  });

  it("works when the private files do not exist", () => {
    const { repo, home } = repoWith({ "a.md": "nothing here\n" });
    expect(scanRepo(repo, join(home, "missing"))).toEqual([]);
  });

  it("finds Notion ids, bot tokens, GitHub tokens and WSL drive paths, and prints only a short piece of each", () => {
    const notionId = "0123456789abcdef".repeat(2);
    const telegram = "1234567890:" + "A".repeat(35);
    const github = "gh" + "p_" + "b".repeat(36);
    const { repo, home } = repoWith({
      "a.md": `desk https://notion.example/page-${notionId}\nsha ${notionId} without the word\n`,
      "b.txt": `token ${telegram}\nkey ${github}\n`,
      "c.sh": "cd /mn" + "t/e/work/secret-app\ncd /mn" + "t/c/path/to/your-app\n",
    });
    const hits = scanRepo(repo, home);
    expect(reasons(hits).sort()).toEqual([
      "a.md:1:a Notion id",
      "b.txt:1:a Telegram bot token",
      "b.txt:2:a GitHub token",
      "c.sh:1:a WSL drive path",
    ]);
    const printed = hits.map(formatHit).join("\n");
    expect(printed).not.toContain(notionId);
    expect(printed).not.toContain(telegram);
    expect(printed).not.toContain(github);
    expect(printed).toContain("(32 characters)");
  });

  it("skips the name check without a data home, and keeps the pattern checks", () => {
    const { repo } = repoWith({ "a.md": "path " + "C:" + "\\Users\\Alice\\x\nMoonbase\n" });
    expect(reasons(scanRepo(repo, null))).toEqual(["a.md:1:a Windows user folder path"]);
  });

  it("an allow list string silences one false positive and nothing else", () => {
    const made = "fedcba98765432100123456789abcdef";
    const other = "0123456789abcdef0123456789abcdef";
    const { repo, home } = repoWith({ "a.md": `notion ${made}\nnotion ${other}\n` });
    mkdirSync(join(repo, "scripts"));
    writeFileSync(join(repo, "scripts", "personal-data-allow.txt"), `# why\n${made} # made-up id for the test\n`);
    git(repo, ["add", "."]);
    expect(reasons(scanRepo(repo, home))).toEqual(["a.md:2:a Notion id"]);
  });

  it("--history finds a secret that was deleted later, names its commit, and reports counts per rule", () => {
    const github = "gh" + "p_" + "c".repeat(36);
    const { repo, home } = repoWith({ "a.md": "clean\n" });
    commit(repo, "a.md", "clean\n", "first", "2026-12-01T10:00:00Z");
    commit(repo, "old.txt", `key ${github}\n`, "add a key", "2026-12-02T10:00:00Z");
    git(repo, ["rm", "-q", "old.txt"]);
    git(repo, ["commit", "-q", "-m", "remove it"], "2026-12-03T10:00:00Z");
    expect(scanRepo(repo, home)).toEqual([]);
    const hits = scanRepo(repo, home, { history: true });
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ file: "old.txt", line: 1, reason: "a GitHub token", commit: expect.stringMatching(/^[0-9a-f]{7}$/) });
    expect(formatHit(hits[0]!)).not.toContain(github);
    expect(countByRule(hits)).toEqual([["a GitHub token", 1]]);
  });

  it("--bundle checks dist/web when it exists and is quiet when it does not", () => {
    const { repo, home } = repoWith({ "a.md": "clean\n" });
    expect(scanRepo(repo, home, { bundle: true })).toEqual([]);
    mkdirSync(join(repo, "dist", "web", "assets"), { recursive: true });
    writeFileSync(join(repo, "dist", "web", "assets", "app.js"), "var p='" + "C:" + "\\Users\\Alice\\app\\';\n");
    expect(reasons(scanRepo(repo, home, { bundle: true }))).toEqual(["dist/web/assets/app.js:1:a Windows user folder path"]);
  });
});
