import { mkdtempSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach } from "vitest";
import { registry } from "../src/core/registry.js";
import { runAction } from "../src/core/run.js";

export type Sandbox = { home: string; work: string };

export function useSandbox(): Sandbox {
  const box = { home: "", work: "" };
  beforeEach(() => {
    const root = mkdtempSync(join(tmpdir(), "autoquest-test-"));
    box.home = join(root, "home");
    box.work = join(root, "work");
    mkdirSync(box.work);
    process.env.AUTOQUEST_HOME = box.home;
  });
  afterEach(() => {
    delete process.env.AUTOQUEST_HOME;
  });
  return box;
}

export function makeFolder(box: Sandbox, name: string): string {
  const dir = join(box.work, name);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export async function act(name: string, input: Record<string, unknown> = {}, dryRun = false, now?: Date) {
  const entry = registry.find((e) => e.name === name);
  if (!entry) throw new Error(`no action ${name}`);
  return runAction(entry, input, { dryRun, now });
}

export function readHomeJson(box: Sandbox, file: string): unknown {
  return JSON.parse(readFileSync(join(box.home, file), "utf8"));
}

export function homeHas(box: Sandbox, file: string): boolean {
  return existsSync(join(box.home, file));
}
