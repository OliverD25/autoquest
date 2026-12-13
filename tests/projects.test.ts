import { describe, expect, it } from "vitest";
import { homeHas, act, makeFolder, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();

type Tracked = { projects: Array<Record<string, unknown>> };

describe("project.track", () => {
  it("tracks a code project with links and the default group", async () => {
    const path = makeFolder(box, "demo-shop");
    const { result, exitCode } = await act("project.track", { name: "Demo Shop", path, repo: "https://example.test/demo" });
    expect(exitCode).toBe(0);
    expect(result.ok && result.changes).toEqual([
      { entity: "project", id: "demo-shop", field: "tracked", from: false, to: true },
    ]);
    const file = readHomeJson(box, "tracked.json") as Tracked;
    expect(file).toMatchObject({
      version: 1,
      projects: [{ id: "demo-shop", name: "Demo Shop", kind: "code", group: "software", links: { repo: "https://example.test/demo" } }],
    });
    expect(file.projects[0]?.path).toBeTruthy();
    expect(typeof file.projects[0]?.addedAt).toBe("string");
  });

  it("tracks a plain project without a folder", async () => {
    const { exitCode } = await act("project.track", { name: "Renovate the kitchen", group: "life" });
    expect(exitCode).toBe(0);
    const file = readHomeJson(box, "tracked.json") as Tracked;
    expect(file.projects[0]).toMatchObject({ id: "renovate-the-kitchen", kind: "plain", group: "life" });
    expect(file.projects[0]).not.toHaveProperty("path");
  });

  it("creates groups.json with the three default groups on first save", async () => {
    await act("project.track", { name: "Demo" });
    const groups = readHomeJson(box, "groups.json") as { groups: Array<{ id: string; name: string }> };
    expect(groups.groups.map((g) => [g.id, g.name])).toEqual([
      ["software", "Software"],
      ["health", "Health"],
      ["life", "Life"],
    ]);
  });

  it("refuses a duplicate id, a duplicate path, a missing path, a file path and an unknown group", async () => {
    const path = makeFolder(box, "a");
    await act("project.track", { name: "Demo Shop", path });
    const dupId = await act("project.track", { name: "demo shop" });
    expect(dupId.exitCode).toBe(2);
    expect(dupId.result.ok === false && dupId.result.error.code).toBe("duplicate_id");
    const dupPath = await act("project.track", { name: "Other", path });
    expect(dupPath.exitCode).toBe(2);
    expect(dupPath.result.ok === false && dupPath.result.error.code).toBe("duplicate_path");
    const missing = await act("project.track", { name: "Ghost", path: `${path}-missing` });
    expect(missing.exitCode).toBe(2);
    const relative = await act("project.track", { name: "Rel", path: "relative/dir" });
    expect(relative.exitCode).toBe(2);
    const badGroup = await act("project.track", { name: "Grp", group: "nope" });
    expect(badGroup.exitCode).toBe(2);
    expect(badGroup.result.ok === false && badGroup.result.error.code).toBe("unknown_group");
    const noName = await act("project.track", { name: "!!!" });
    expect(noName.exitCode).toBe(2);
  });

  it("--dry-run writes nothing", async () => {
    const path = makeFolder(box, "demo-shop");
    const { result, exitCode } = await act("project.track", { name: "Demo Shop", path }, true);
    expect(exitCode).toBe(0);
    expect(result.ok && result.dry_run).toBe(true);
    expect(result.ok && result.changes).toHaveLength(1);
    expect(homeHas(box, "tracked.json")).toBe(false);
    expect(homeHas(box, "groups.json")).toBe(false);
  });
});

describe("project.untrack, list and update", () => {
  it("untracks a project and refuses an unknown id", async () => {
    await act("project.track", { name: "Demo Shop" });
    const dry = await act("project.untrack", { id: "demo-shop" }, true);
    expect(dry.exitCode).toBe(0);
    expect((readHomeJson(box, "tracked.json") as Tracked).projects).toHaveLength(1);
    const done = await act("project.untrack", { id: "demo-shop" });
    expect(done.result.ok && done.result.changes[0]).toMatchObject({ field: "tracked", from: true, to: false });
    expect((readHomeJson(box, "tracked.json") as Tracked).projects).toHaveLength(0);
    const unknown = await act("project.untrack", { id: "demo-shop" });
    expect(unknown.exitCode).toBe(2);
  });

  it("lists projects, with an optional group filter", async () => {
    await act("project.track", { name: "Demo Shop" });
    await act("project.track", { name: "Kitchen", group: "life" });
    const all = await act("project.list");
    expect(all.result.ok && (all.result.data as Tracked).projects).toHaveLength(2);
    const life = await act("project.list", { group: "life" });
    expect(life.result.ok && (life.result.data as Tracked).projects.map((p) => p.id)).toEqual(["kitchen"]);
    const bad = await act("project.list", { group: "nope" });
    expect(bad.exitCode).toBe(2);
  });

  it("lists nothing when no data folder exists, without creating it", async () => {
    const { result } = await act("project.list");
    expect(result.ok && (result.data as Tracked).projects).toEqual([]);
    expect(homeHas(box, "tracked.json")).toBe(false);
  });

  it("updates only what is given, including the group", async () => {
    await act("project.track", { name: "Demo Shop", chat: "chat-1", repo: "r1" });
    const { result } = await act("project.update", { id: "demo-shop", name: "Demo Store", repo: "r2", group: "life" });
    expect(result.ok && result.changes.map((c) => c.field).sort()).toEqual(["group", "links.repo", "name"]);
    const p = (readHomeJson(box, "tracked.json") as Tracked).projects[0];
    expect(p).toMatchObject({ id: "demo-shop", name: "Demo Store", group: "life", links: { chat: "chat-1", repo: "r2" } });
  });

  it("update refuses an unknown id, an unknown group and an empty update; dry-run saves nothing", async () => {
    await act("project.track", { name: "Demo Shop" });
    expect((await act("project.update", { id: "x", name: "A" })).exitCode).toBe(2);
    expect((await act("project.update", { id: "demo-shop", group: "nope" })).exitCode).toBe(2);
    expect((await act("project.update", { id: "demo-shop" })).exitCode).toBe(2);
    const dry = await act("project.update", { id: "demo-shop", name: "Changed" }, true);
    expect(dry.result.ok && dry.result.dry_run).toBe(true);
    expect((readHomeJson(box, "tracked.json") as Tracked).projects[0]?.name).toBe("Demo Shop");
  });
});
