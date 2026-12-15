import { describe, expect, it } from "vitest";
import { loadEvents } from "../src/core/event-log.js";
import { isDoneName, parseDatabaseId } from "../src/readers/notion.js";
import { setOutsideForTests } from "../src/readers/outside.js";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";
import { jsonResponse, LATER, NOW, syncData, trackedRepo } from "./reader-helpers.js";

const box = useSandbox();
const DB = "0123456789abcdef0123456789abcdef";
const LINK = `https://www.notion.so/made-up-space/Desk-${DB}?v=fedcba9876543210fedcba9876543210`;
const FAKE_TOKEN = "secret_FAKE_TOKEN_VALUE_123";

const card = (id: string, status: string | null, title = `Card ${id}`) => ({
  id,
  url: `https://www.notion.so/${id}`,
  last_edited_time: "2026-12-15T09:00:00.000Z",
  properties: {
    Name: { type: "title", title: [{ plain_text: title }] },
    ...(status === null ? {} : { Status: { type: "status", status: { name: status } } }),
  },
});

function fakeNotion(pages: Array<Array<ReturnType<typeof card>>> | number, calls: Array<{ url: string; init: RequestInit }> = []) {
  setOutsideForTests({
    env: { NOTION_TOKEN: FAKE_TOKEN },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init as RequestInit });
      if (typeof pages === "number") return jsonResponse(pages, { message: "nope" });
      const sent = JSON.parse(String((init as RequestInit).body)) as { start_cursor?: string };
      const i = sent.start_cursor ? Number(sent.start_cursor) : 0;
      return jsonResponse(200, { results: pages[i] ?? [], has_more: i + 1 < pages.length, next_cursor: String(i + 1) });
    },
  });
  return calls;
}
const cardEvents = async () => (await loadEvents()).filter((e) => e.kind === "card_done");

describe("notion helpers", () => {
  it("finds the database id in a link", () => {
    expect(parseDatabaseId(LINK)).toBe(DB);
    expect(parseDatabaseId(`https://www.notion.so/${DB.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")}`)).toBe(DB);
    expect(parseDatabaseId("https://www.notion.so/no-id-here")).toBeNull();
    expect(parseDatabaseId(undefined)).toBeNull();
  });

  it("detects done names with emoji and never rejected or archived ones", () => {
    expect(isDoneName("✅ Done")).toBe(true);
    expect(isDoneName("DONE")).toBe(true);
    expect(isDoneName("🚫 Rejected, done with it")).toBe(false);
    expect(isDoneName("Archived (done)")).toBe(false);
    expect(isDoneName("In progress")).toBe(false);
  });
});

describe("notion reader", () => {
  it("first run gives nothing; a newly done card gives one event once; leaving and returning gives nothing more", async () => {
    await trackedRepo(box, "widget", { notionDesk: LINK });
    const calls = fakeNotion([[card("p1", "✅ Done"), card("p2", "In progress"), card("p3", "Rejected"), card("p4", "Archived")]]);
    await act("sync.run", {}, false, NOW);
    expect(await cardEvents()).toEqual([]);
    expect(calls[0]?.url).toBe(`https://api.notion.com/v1/databases/${DB}/query`);
    expect((calls[0]?.init.headers as Record<string, string>)["Notion-Version"]).toBe("2022-06-28");
    expect(readHomeJson(box, "readers.json")).toEqual({ version: 1, readers: { notion: { widget: { knownDone: ["p1"] } } } });

    fakeNotion([[card("p1", "✅ Done"), card("p2", "Done ✅", "Made-up finished work")]]);
    await act("sync.run", {}, false, LATER);
    const events = await cardEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: `card:${DB}:p2`, projectId: "widget", title: "Made-up finished work", at: "2026-12-15T09:00:00.000Z", data: { url: "https://www.notion.so/p2" } });

    fakeNotion([[card("p2", "In progress")]]);
    await act("sync.run", {}, false, LATER);
    fakeNotion([[card("p2", "Done")]]);
    await act("sync.run", {}, false, LATER);
    expect(await cardEvents()).toHaveLength(1);
  });

  it("pages through the results", async () => {
    await trackedRepo(box, "widget", { notionDesk: LINK });
    const calls = fakeNotion([[card("a", "Done")], [card("b", "Done")], [card("c", "Done")]]);
    await act("sync.run", {}, false, NOW);
    expect(calls).toHaveLength(3);
    expect((readHomeJson(box, "readers.json") as { readers: { notion: { widget: { knownDone: string[] } } } }).readers.notion.widget.knownDone).toEqual(["a", "b", "c"]);
  });

  it("stops at 500 cards", async () => {
    await trackedRepo(box, "widget", { notionDesk: LINK });
    const page = (from: number) => Array.from({ length: 100 }, (_, i) => card(`c${from + i}`, "Done"));
    const calls = fakeNotion([page(0), page(100), page(200), page(300), page(400), page(500), page(600)]);
    await act("sync.run", {}, false, NOW);
    expect(calls).toHaveLength(5);
  });

  it("is off without NOTION_TOKEN", async () => {
    await trackedRepo(box, "widget", { notionDesk: LINK });
    setOutsideForTests({ env: {} });
    const r = await act("sync.run", {}, false, NOW);
    expect(syncData(r).notes).toContain("reader notion is off: NOTION_TOKEN is not set");
    expect(homeHas(box, "readers.json")).toBe(false);
  });

  it("404 becomes a note for that project and the others go on", async () => {
    await trackedRepo(box, "widget", { notionDesk: LINK });
    await trackedRepo(box, "gadget", { notionDesk: `https://www.notion.so/Desk-${"b".repeat(32)}` });
    setOutsideForTests({
      env: { NOTION_TOKEN: FAKE_TOKEN },
      fetch: async (url) => (String(url).includes(DB) ? jsonResponse(404, {}) : jsonResponse(200, { results: [card("g1", "Done")], has_more: false })),
    });
    const r = await act("sync.run", {}, false, NOW);
    expect(r.exitCode).toBe(0);
    expect(syncData(r).notes).toContain("reader notion failed for widget: Notion answered 404: the token cannot see this desk");
    expect(syncData(r).skipped).toEqual([]);
    const saved = readHomeJson(box, "readers.json") as { readers: { notion: Record<string, unknown> } };
    expect(Object.keys(saved.readers.notion)).toEqual(["gadget"]);
  });

  it("never lets the token into the result, the notes, the audit line or any file", async () => {
    await trackedRepo(box, "widget", { notionDesk: LINK });
    fakeNotion(401);
    const r = await act("sync.run", {}, false, NOW);
    fakeNotion([[card("p1", "Done")]]);
    const r2 = await act("sync.run", {}, false, LATER);
    expect(JSON.stringify(r) + JSON.stringify(r2)).not.toContain(FAKE_TOKEN);
    const { readFileSync, readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    for (const name of readdirSync(box.home, { recursive: true, encoding: "utf8" })) {
      try {
        expect(readFileSync(join(box.home, name), "utf8"), name).not.toContain(FAKE_TOKEN);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "EISDIR") throw err;
      }
    }
  });
});
