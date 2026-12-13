import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { taskEvents } from "../src/core/tasks.js";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();

type TasksFile = { nextNumber: number; tasks: Array<Record<string, unknown>> };
type Lists = { now: Array<{ id: string }>; next: Array<{ id: string }>; doneToday: Array<{ id: string }> };

const code = (r: Awaited<ReturnType<typeof act>>) => (r.result.ok ? "ok" : r.result.error.code);

describe("task.add", () => {
  it("adds a task with defaults and numbers ids", async () => {
    const a = await act("task.add", { title: "Call the plumber" });
    expect(a.exitCode).toBe(0);
    await act("task.add", { title: "Buy paint", lane: "now", due: "2026-12-20", minutes: "30", source: "chat" });
    const file = readHomeJson(box, "tasks.json") as TasksFile;
    expect(file.nextNumber).toBe(3);
    expect(file.tasks[0]).toMatchObject({ id: "t1", group: "life", lane: "next", status: "open", closedAt: null });
    expect(file.tasks[1]).toMatchObject({ id: "t2", lane: "now", due: "2026-12-20", minutes: 30, source: "chat" });
  });

  it("takes the group from the project", async () => {
    await act("project.track", { name: "Demo Shop" });
    const r = await act("task.add", { title: "Fix cart", project: "demo-shop" });
    expect(r.result.ok && (r.result.data as { task: { group: string } }).task.group).toBe("software");
    expect(code(await act("task.add", { title: "X", project: "demo-shop", group: "life" }))).toBe("group_conflict");
  });

  it("refuses an unknown group, an unknown project and a bad date", async () => {
    expect(code(await act("task.add", { title: "X", group: "nope" }))).toBe("unknown_group");
    expect(code(await act("task.add", { title: "X", project: "nope" }))).toBe("unknown_project");
    expect(code(await act("task.add", { title: "X", due: "2026-02-31" }))).toBe("bad_date");
    expect(code(await act("task.add", { title: "X", due: "tomorrow" }))).toBe("bad_date");
    expect((await act("task.add", { title: "X", due: "nope" })).exitCode).toBe(2);
    expect((await act("task.add", { title: "X", minutes: "-5" })).exitCode).toBe(1);
    expect((await act("task.add", { title: "X", lane: "later" })).exitCode).toBe(1);
  });

  it("--dry-run writes nothing", async () => {
    const r = await act("task.add", { title: "X" }, true);
    expect(r.result.ok && r.result.dry_run).toBe(true);
    expect(homeHas(box, "tasks.json")).toBe(false);
  });
});

describe("task.list, update, done, drop", () => {
  it("lists open tasks by lane, sorted by due date, and filters", async () => {
    await act("task.add", { title: "A", lane: "now" });
    await act("task.add", { title: "B", due: "2026-12-30" });
    await act("task.add", { title: "C", due: "2026-12-20" });
    await act("task.add", { title: "D", group: "health" });
    const all = await act("task.list");
    const data = all.result.ok ? (all.result.data as Lists) : null;
    expect(data?.now.map((t) => t.id)).toEqual(["t1"]);
    expect(data?.next.map((t) => t.id)).toEqual(["t3", "t2", "t4"]);
    const health = await act("task.list", { group: "health" });
    expect(health.result.ok && (health.result.data as Lists).next.map((t) => t.id)).toEqual(["t4"]);
    expect((await act("task.list", { group: "nope" })).exitCode).toBe(2);
    expect((await act("task.list", { project: "nope" })).exitCode).toBe(2);
    expect(homeHas(box, "groups.json")).toBe(false);
  });

  it("done and drop close a task once, and doneToday shows it", async () => {
    await act("task.add", { title: "A" });
    await act("task.add", { title: "B" });
    const dry = await act("task.done", { id: "t1" }, true);
    expect(dry.result.ok && dry.result.dry_run).toBe(true);
    expect((readHomeJson(box, "tasks.json") as TasksFile).tasks[0]?.status).toBe("open");
    const done = await act("task.done", { id: "t1" });
    expect(done.result.ok && done.result.changes[0]).toMatchObject({ field: "status", from: "open", to: "done" });
    expect(code(await act("task.done", { id: "t1" }))).toBe("task_not_open");
    expect(code(await act("task.drop", { id: "t1" }))).toBe("task_not_open");
    expect(code(await act("task.done", { id: "t9" }))).toBe("unknown_task");
    await act("task.drop", { id: "t2" });
    const file = readHomeJson(box, "tasks.json") as TasksFile;
    expect(file.tasks.map((t) => t.status)).toEqual(["done", "dropped"]);
    expect(file.tasks[0]?.closedAt).toEqual(expect.any(String));
    const list = await act("task.list");
    const data = list.result.ok ? (list.result.data as Lists) : null;
    expect(data?.next).toEqual([]);
    expect(data?.doneToday.map((t) => t.id)).toEqual(["t1"]);
    const dropped = await act("task.list", { status: "dropped" });
    expect(dropped.result.ok && (dropped.result.data as Lists).next.map((t) => t.id)).toEqual(["t2"]);
  });

  it("updates only the given fields", async () => {
    await act("task.add", { title: "A" });
    await act("project.track", { name: "Demo Shop" });
    const r = await act("task.update", { id: "t1", title: "A2", lane: "now", minutes: "15", project: "demo-shop" });
    expect(r.result.ok && r.result.changes.map((c) => c.field).sort()).toEqual(["group", "lane", "minutes", "projectId", "title"]);
    expect((readHomeJson(box, "tasks.json") as TasksFile).tasks[0]).toMatchObject({
      title: "A2",
      lane: "now",
      minutes: 15,
      group: "software",
      projectId: "demo-shop",
    });
  });

  it("update refuses bad input and --dry-run writes nothing", async () => {
    await act("task.add", { title: "A" });
    expect(code(await act("task.update", { id: "t1" }))).toBe("nothing_to_update");
    expect(code(await act("task.update", { id: "t9", title: "X" }))).toBe("unknown_task");
    expect(code(await act("task.update", { id: "t1", due: "bad" }))).toBe("bad_date");
    expect(code(await act("task.update", { id: "t1", group: "nope" }))).toBe("unknown_group");
    expect(code(await act("task.update", { id: "t1", project: "nope" }))).toBe("unknown_project");
    const dry = await act("task.update", { id: "t1", title: "Changed" }, true);
    expect(dry.result.ok && dry.result.dry_run).toBe(true);
    expect((readHomeJson(box, "tasks.json") as TasksFile).tasks[0]?.title).toBe("A");
    expect(readFileSync(join(box.home, "tasks.json"), "utf8")).not.toContain("Changed");
  });
});

describe("taskEvents", () => {
  it("returns one task_done event per done task, with onTime when a due date is set", async () => {
    await act("project.track", { name: "Demo Shop" });
    const early = "2000-01-01";
    await act("task.add", { title: "Late one", due: early, minutes: "20" });
    await act("task.add", { title: "On time", due: "2999-01-01", project: "demo-shop" });
    await act("task.add", { title: "No due" });
    await act("task.add", { title: "Open one" });
    for (const id of ["t1", "t2", "t3"]) await act("task.done", { id });
    const events = await taskEvents(null);
    expect(events.map((e) => e.id).sort()).toEqual(["task:t1", "task:t2", "task:t3"]);
    expect(events.every((e) => e.kind === "task_done")).toBe(true);
    const byId = Object.fromEntries(events.map((e) => [e.id, e]));
    expect(byId["task:t1"]?.data).toMatchObject({ group: "life", minutes: 20, due: early, onTime: false });
    expect(byId["task:t2"]).toMatchObject({ projectId: "demo-shop", data: { onTime: true } });
    expect(byId["task:t3"]?.projectId).toBeNull();
    expect(byId["task:t3"]?.data).not.toHaveProperty("onTime");
    expect(Number.isNaN(Date.parse(byId["task:t3"]?.at ?? ""))).toBe(false);
  });

  it("filters by since", async () => {
    await act("task.add", { title: "A" });
    await act("task.done", { id: "t1" });
    expect(await taskEvents("2999-01-01T00:00:00Z")).toEqual([]);
    expect(await taskEvents("2000-01-01T00:00:00Z")).toHaveLength(1);
  });
});
