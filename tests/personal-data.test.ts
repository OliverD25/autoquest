import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { scanRepo } from "../scripts/check-no-personal-data.js";
import { git } from "./helpers.js";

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
});
