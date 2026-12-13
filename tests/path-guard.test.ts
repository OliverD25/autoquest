import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { listTrackedDir, PathRefusedError, readTrackedFile, resolveTracked } from "../src/core/path-guard.js";
import { act, makeFolder, useSandbox } from "./helpers.js";

const box = useSandbox();

async function trackDemo() {
  const root = makeFolder(box, "demo-shop");
  writeFileSync(join(root, "notes.txt"), "hello");
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "a.md"), "a");
  await act("project.track", { name: "Demo Shop", path: root });
  return root;
}

describe("path guard", () => {
  it("reads a file inside a tracked project and lists a folder", async () => {
    await trackDemo();
    expect(await readTrackedFile("demo-shop", "notes.txt")).toBe("hello");
    expect(await readTrackedFile("demo-shop", "docs/a.md")).toBe("a");
    expect(await listTrackedDir("demo-shop", "docs")).toEqual(["a.md"]);
  });

  it("refuses a path with .. that leaves the root", async () => {
    await trackDemo();
    await expect(readTrackedFile("demo-shop", "../outside.txt")).rejects.toBeInstanceOf(PathRefusedError);
    await expect(readTrackedFile("demo-shop", "docs/../../x")).rejects.toMatchObject({ reason: "outside_root" });
  });

  it("refuses an absolute path outside the root", async () => {
    await trackDemo();
    const outside = join(box.work, "secret.txt");
    writeFileSync(outside, "secret");
    await expect(readTrackedFile("demo-shop", outside)).rejects.toMatchObject({ reason: "outside_root" });
    await expect(resolveTracked("demo-shop", outside)).rejects.toBeInstanceOf(PathRefusedError);
  });

  it("refuses an untracked project id", async () => {
    await expect(readTrackedFile("nobody", "notes.txt")).rejects.toMatchObject({ reason: "unknown_project" });
  });

  it("refuses every read for a plain project", async () => {
    await act("project.track", { name: "Kitchen", group: "life" });
    await expect(readTrackedFile("kitchen", "x.txt")).rejects.toMatchObject({ reason: "plain_project" });
    await expect(listTrackedDir("kitchen", ".")).rejects.toBeInstanceOf(PathRefusedError);
    await expect(resolveTracked("kitchen", "")).rejects.toBeInstanceOf(PathRefusedError);
  });

  it("refuses a symlink inside the project that points outside", async (ctx) => {
    const root = await trackDemo();
    const outside = makeFolder(box, "elsewhere");
    writeFileSync(join(outside, "secret.txt"), "secret");
    try {
      symlinkSync(outside, join(root, "link"), "junction");
    } catch (err) {
      ctx.skip(`this OS refused to create a symlink: ${(err as Error).message}`);
    }
    await expect(readTrackedFile("demo-shop", "link/secret.txt")).rejects.toMatchObject({ reason: "outside_root" });
    await expect(listTrackedDir("demo-shop", "link")).rejects.toBeInstanceOf(PathRefusedError);
  });

  it("returns null or an empty list for a missing file inside a tracked project", async () => {
    await trackDemo();
    expect(await readTrackedFile("demo-shop", "nope.txt")).toBeNull();
    expect(await readTrackedFile("demo-shop", "no/such/dir/file.txt")).toBeNull();
    expect(await listTrackedDir("demo-shop", "no-dir")).toEqual([]);
    expect(await resolveTracked("demo-shop", "nope.txt")).toBeNull();
  });
});

describe("readers must use the path guard", () => {
  it("the lint rule rejects fs imports under src/readers", async () => {
    const eslint = new ESLint();
    for (const source of [
      'import { readFileSync } from "node:fs";\nreadFileSync;\n',
      'import fs from "fs";\nfs;\n',
      'import { readFile } from "node:fs/promises";\nreadFile;\n',
    ]) {
      const [result] = await eslint.lintText(source, { filePath: join(process.cwd(), "src/readers/example.ts") });
      expect(result?.messages.some((m) => m.ruleId === "no-restricted-imports"), source).toBe(true);
    }
  });

  it("child_process is banned in readers except git.ts", async () => {
    const source = 'import { execFile } from "node:child_process";\nexecFile;\n';
    const hit = async (file: string) =>
      (await new ESLint().lintText(source, { filePath: join(process.cwd(), file) }))[0]?.messages.some(
        (m) => m.ruleId === "no-restricted-imports",
      );
    expect(await hit("src/readers/other.ts")).toBe(true);
    expect(await hit("src/readers/git.ts")).toBe(false);
  });

  it("the same import is allowed outside src/readers", async () => {
    const [result] = await new ESLint().lintText('import { readFileSync } from "node:fs";\nreadFileSync;\n', {
      filePath: join(process.cwd(), "src/core/example.ts"),
    });
    expect(result?.messages.some((m) => m.ruleId === "no-restricted-imports")).toBe(false);
  });
});
