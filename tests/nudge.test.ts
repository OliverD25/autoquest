import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setTelegramFetch, type FetchLike } from "../src/core/telegram.js";
import { runCli } from "../src/doors/cli.js";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();
const TOKEN = "123456789:FAKE_token_for_tests_abcdefghij";
const CHAT = "99887766";
const DAY = (d: number) => new Date(2026, 11, d, 12, 0, 0);

type Call = { url: string; body: Record<string, unknown> };
let calls: Call[];
let reply: { ok: boolean; status: number; body: string };
const fake: FetchLike = async (url, init) => {
  calls.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown> });
  return { ok: reply.ok, status: reply.status, text: async () => reply.body };
};

beforeEach(() => {
  calls = [];
  reply = { ok: true, status: 200, body: '{"ok":true}' };
  setTelegramFetch(fake);
  process.env.TELEGRAM_BOT_TOKEN = TOKEN;
  process.env.TELEGRAM_CHAT_ID = CHAT;
});
afterEach(() => {
  setTelegramFetch(null);
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
});

async function setup() {
  await act("project.track", { name: "Alpha", group: "life" }, false, DAY(1));
  await act("project.track", { name: "Beta", group: "life" }, false, DAY(3));
  await act("project.track", { name: "Gamma", group: "life" }, false, DAY(8));
  await act("task.add", { title: "Call the plumber", project: "alpha", minutes: 20 }, false, DAY(1));
  await act("task.add", { title: "Pick tiles", project: "beta", minutes: 20 }, false, DAY(3));
}
const data = (r: { result: { ok: boolean } }) => (r.result as unknown as { data: Record<string, unknown> }).data;
const run = (input: Record<string, unknown> = {}, now = DAY(10), dry = false) => act("nudge.run", input, dry, now);

describe("nudge.run", () => {
  it("names the most idle project that has a quest; a project with nothing to do is skipped", async () => {
    await setup();
    const r = await run();
    expect(r.exitCode).toBe(0);
    const d = data(r);
    expect(d.outcome).toBe("sent");
    expect(d.project).toEqual({ id: "alpha", name: "Alpha", idleDays: 9 });
    expect(d.alsoIdle).toEqual([{ id: "beta", name: "Beta", idleDays: 7 }]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(calls[0]?.body).toMatchObject({ chat_id: CHAT, disable_web_page_preview: true });
    expect(calls[0]?.body.text).toBe(d.message);
  });

  it("builds the message for one idle project and for several", async () => {
    await setup();
    const several = data(await run({}, DAY(10), true)).message as string;
    expect(several.split("\n")).toEqual([
      "AutoQuest: Alpha has been quiet for 9 days.",
      "Quest (30 min): Call the plumber",
      expect.stringMatching(/^Why: /),
      "Also quiet: Beta (7 d)",
    ]);
    expect(several.length).toBeLessThanOrEqual(400);
    const one = data(await run({ days: 8 }, DAY(10), true)).message as string;
    expect(one).not.toContain("Also quiet");
  });

  it("respects --days and reports nothing_idle", async () => {
    await setup();
    expect(data(await run({}, DAY(4)))).toMatchObject({ outcome: "sent", project: { id: "alpha", idleDays: 3 } });
    const r = await run({ days: 60 }, DAY(5));
    expect(data(r).outcome).toBe("nothing_idle");
    expect(calls).toHaveLength(1);
  });

  it("counts a project with no events from the day it was tracked", async () => {
    await act("project.track", { name: "Alpha", group: "life" }, false, DAY(1));
    await act("task.add", { title: "Start", project: "alpha" }, false, DAY(1));
    expect(data(await run({}, DAY(3))).outcome).toBe("nothing_idle");
    expect(data(await run({}, DAY(4)))).toMatchObject({ outcome: "sent", project: { idleDays: 3 } });
  });

  it("skips a project with nothing to do", async () => {
    await act("project.track", { name: "Alpha", group: "life" }, false, DAY(1));
    const r = await run({}, DAY(10));
    expect(data(r).outcome).toBe("nothing_idle");
    expect(calls).toHaveLength(0);
  });

  it("sends once per local day, again the next day, and again with --force", async () => {
    await setup();
    expect(data(await run()).outcome).toBe("sent");
    const second = await run({}, new Date(2026, 11, 10, 18, 0, 0));
    expect(second.exitCode).toBe(0);
    expect(data(second).outcome).toBe("already_sent_today");
    expect(calls).toHaveLength(1);
    expect(data(await run({ force: "true" })).outcome).toBe("sent");
    expect(data(await run({}, DAY(11))).outcome).toBe("sent");
    expect(calls).toHaveLength(3);
    const file = readHomeJson(box, "nudges.json") as { version: number; sent: Array<{ day: string; projectId: string }> };
    expect(file.version).toBe(1);
    expect(file.sent.map((s) => s.day)).toEqual(["2026-12-10", "2026-12-10", "2026-12-11"]);
  });

  it("dry run returns the message and sends and writes nothing", async () => {
    await setup();
    const r = await run({}, DAY(10), true);
    expect(data(r)).toMatchObject({ outcome: "dry_run", project: { id: "alpha" } });
    expect(typeof data(r).message).toBe("string");
    expect(calls).toHaveLength(0);
    expect(homeHas(box, "nudges.json")).toBe(false);
  });

  it("is not_configured with exit code 2 and names the variables, not values", async () => {
    await setup();
    delete process.env.TELEGRAM_BOT_TOKEN;
    const r = await run();
    expect(r.exitCode).toBe(2);
    const text = JSON.stringify(r.result);
    expect(text).toContain("not_configured");
    expect(text).toContain("TELEGRAM_BOT_TOKEN");
    expect(text).toContain("telegram.json");
    expect(calls).toHaveLength(0);
    expect(homeHas(box, "nudges.json")).toBe(false);
  });

  it("takes values from telegram.json, and the environment wins", async () => {
    await setup();
    const { writeFileSync, mkdirSync } = await import("node:fs");
    mkdirSync(box.home, { recursive: true });
    writeFileSync(join(box.home, "telegram.json"), JSON.stringify({ botToken: "111111:FILE_token_abcdefghijklmnop", chatId: "555" }));
    delete process.env.TELEGRAM_BOT_TOKEN;
    expect((await run()).exitCode).toBe(0);
    expect(calls[0]?.url).toContain("111111:FILE_token_abcdefghijklmnop");
    expect(calls[0]?.body.chat_id).toBe(CHAT);
    process.env.TELEGRAM_BOT_TOKEN = TOKEN;
    await run({ force: true });
    expect(calls[1]?.url).toContain(TOKEN);
  });

  it("a Telegram error gives exit 2 and no token or chat id anywhere", async () => {
    await setup();
    reply = { ok: false, status: 400, body: JSON.stringify({ description: `Bad Request: chat ${CHAT} not found at bot${TOKEN}` }) };
    const out: string[] = [];
    const code = await runCli(["nudge", "run"], { write: (s) => out.push(s), json: true });
    expect(code).toBe(2);
    const r = await run({ force: true }, DAY(10));
    expect(r.exitCode).toBe(2);
    const everything = JSON.stringify(r.result) + out.join("\n") + (homeHas(box, "audit.jsonl") ? readFileSync(join(box.home, "audit.jsonl"), "utf8") : "");
    expect(everything).toContain("HTTP 400");
    expect(everything).toContain("Bad Request");
    expect(everything).not.toContain(TOKEN);
    expect(everything).not.toContain("FAKE_token");
    expect(everything).not.toContain(CHAT);
    expect(homeHas(box, "nudges.json")).toBe(false);
  });

  it("a network failure gives exit 2 without the address", async () => {
    await setup();
    setTelegramFetch(async (url) => {
      throw new Error(`connect failed for ${url}`);
    });
    const r = await run();
    expect(r.exitCode).toBe(2);
    expect(JSON.stringify(r.result)).not.toContain(TOKEN);
  });

  it("writes an audit entry for a real send, without the token", async () => {
    await setup();
    const r = await run();
    expect((r.result as { audit_id: string | null }).audit_id).toMatch(/^a_/);
    const audit = readFileSync(join(box.home, "audit.jsonl"), "utf8");
    expect(audit).toContain('"action":"nudge.run"');
    expect(audit).not.toContain(TOKEN);
    expect(audit).not.toContain(CHAT);
  });

  it("rejects days outside 1 to 60 with exit code 1", async () => {
    expect((await run({ days: 0 })).exitCode).toBe(1);
    expect((await run({ days: 61 })).exitCode).toBe(1);
  });
});


