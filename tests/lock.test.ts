import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { withDataLock } from "../src/core/lock.js";
import { act, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();

describe("data lock", () => {
  it("two changing commands at the same moment both succeed and keep valid data", async () => {
    const results = await Promise.all([
      act("group.add", { name: "Alpha" }),
      act("group.add", { name: "Beta" }),
      act("group.add", { name: "Gamma" }),
    ]);
    expect(results.map((r) => r.result.ok)).toEqual([true, true, true]);
    const text = JSON.stringify(readHomeJson(box, "groups.json"));
    for (const n of ["Alpha", "Beta", "Gamma"]) expect(text).toContain(n);
    for (const f of readdirSync(box.home)) {
      if (f.endsWith(".json")) JSON.parse(readFileSync(join(box.home, f), "utf8"));
    }
    expect(existsSync(join(box.home, "autoquest.lock"))).toBe(false);
  });

  it("takes over a lock that is too old", async () => {
    mkdirSync(box.home, { recursive: true });
    writeFileSync(join(box.home, "autoquest.lock"), JSON.stringify({ pid: process.pid, time: Date.now() - 60_000 }));
    expect((await act("group.add", { name: "Delta" })).result.ok).toBe(true);
  });

  it("takes over a lock whose process is gone", async () => {
    mkdirSync(box.home, { recursive: true });
    writeFileSync(join(box.home, "autoquest.lock"), JSON.stringify({ pid: 2 ** 22 + 12345, time: Date.now() }));
    expect((await act("group.add", { name: "Echo" })).result.ok).toBe(true);
  });

  it("releases the lock after the action throws", async () => {
    await expect(
      withDataLock(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(existsSync(join(box.home, "autoquest.lock"))).toBe(false);
  });

  it("dry run and read-only commands take no lock", async () => {
    mkdirSync(box.home, { recursive: true });
    writeFileSync(join(box.home, "autoquest.lock"), JSON.stringify({ pid: process.pid, time: Date.now() }));
    expect((await act("group.add", { name: "Zed" }, true)).result.ok).toBe(true);
    expect((await act("group.list")).result.ok).toBe(true);
  });
});
