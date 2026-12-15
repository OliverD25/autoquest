import { mkdirSync, writeFileSync } from "node:fs";
import { get, request } from "node:http";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../src/doors/cli.js";
import { startServer, webDirFor, type RunningServer } from "../src/doors/serve.js";
import { WORLD } from "../src/core/world.js";
import { act, makeFolder, useSandbox } from "./helpers.js";

const box = useSandbox();
let running: RunningServer | null = null;

afterEach(async () => {
  await running?.close();
  running = null;
});

async function start(web?: string, extra: { pollMs?: number } = {}) {
  running = await startServer({ port: 0, web: web ?? join(box.work, "missing-web"), ...extra });
  return `http://127.0.0.1:${running.port}`;
}

function rawGet(port: number, path: string): Promise<{ status: number; body: string }> {
  return new Promise((done, fail) => {
    get({ host: "127.0.0.1", port, path }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => done({ status: res.statusCode ?? 0, body }));
    }).on("error", fail);
  });
}

describe("autoquest serve", () => {
  it("finds the built screen in dist/web when run from source, and says to build first when there is none", async () => {
    const doors = join(makeFolder(box, "repo"), "src", "doors");
    mkdirSync(doors, { recursive: true });
    const beside = join(doors, "..", "web");
    expect(webDirFor(doors)).toBe(join(box.work, "repo", "src", "web"));
    mkdirSync(join(box.work, "repo", "dist", "web"), { recursive: true });
    expect(webDirFor(doors)).toBe(join(box.work, "repo", "dist", "web"));
    mkdirSync(beside);
    expect(webDirFor(doors)).toBe(beside);
    const url = await start();
    expect(await (await fetch(`${url}/`)).text()).toContain("pnpm build");
  });

  it("shows a placeholder with the player level and XP when the screen is not built", async () => {
    const url = await start();
    expect(running?.web).toBeNull();
    const before = await (await fetch(`${url}/`)).text();
    expect(before).toContain("not built yet");
    expect(before).toContain("autoquest sync run");
    await act("sync.run");
    const page = await fetch(`${url}/`);
    expect(page.headers.get("content-type")).toContain("text/html");
    const html = await page.text();
    expect(html).toContain("not built yet");
    expect(html).toMatch(/Player level <strong>0<\/strong>, <strong>0<\/strong> XP/);
  });

  it("serves files from the web folder with the right content types", async () => {
    const web = makeFolder(box, "web");
    mkdirSync(join(web, "assets"));
    writeFileSync(join(web, "index.html"), "<h1>screen</h1>");
    writeFileSync(join(web, "assets", "app.js"), "export {}");
    writeFileSync(join(web, "assets", "a.css"), "a{}");
    writeFileSync(join(web, "assets", "d.json"), "{}");
    writeFileSync(join(web, "assets", "i.svg"), "<svg/>");
    writeFileSync(join(web, "assets", "f.woff2"), "x");
    const url = await start(web);
    expect(await (await fetch(`${url}/`)).text()).toBe("<h1>screen</h1>");
    const types: Record<string, string> = {
      "app.js": "text/javascript",
      "a.css": "text/css",
      "d.json": "application/json",
      "i.svg": "image/svg+xml",
      "f.woff2": "font/woff2",
    };
    for (const [file, type] of Object.entries(types)) {
      const res = await fetch(`${url}/assets/${file}`);
      expect(res.status, file).toBe(200);
      expect(res.headers.get("content-type"), file).toContain(type);
    }
    expect((await fetch(`${url}/assets/missing.js`)).status).toBe(404);
    expect((await fetch(`${url}/assets`)).status).toBe(404);
  });

  it("refuses a path that leaves the web folder", async () => {
    const web = makeFolder(box, "web");
    writeFileSync(join(web, "index.html"), "ok");
    writeFileSync(join(box.work, "secret.txt"), "private");
    await start(web);
    const port = running!.port;
    for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/assets/../../secret.txt", "/%2e%2e%5csecret.txt", "/%00"]) {
      const res = await rawGet(port, path);
      expect(res.body, path).not.toContain("private");
      expect([400, 403, 404], path).toContain(res.status);
    }
  });

  it("answers /api/state with the file, or a 404 hint", async () => {
    const url = await start();
    const missing = await fetch(`${url}/api/state`);
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as { hint: string }).hint).toContain("autoquest sync run");
    await act("sync.run");
    const res = await fetch(`${url}/api/state`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { schemaVersion: number }).schemaVersion).toBe(1);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("answers /api/world with the library", async () => {
    const url = await start();
    const body = (await (await fetch(`${url}/api/world`)).json()) as { world: Array<{ id: string }> };
    expect(body.world.map((w) => w.id)).toEqual(WORLD.map((w) => w.id));
  });

  it("sends one state event when the state file is rewritten", async () => {
    await act("sync.run");
    const url = await start(undefined, { pollMs: 200 });
    const events: string[] = [];
    let text = "";
    const req = get(`${url}/api/events`, (res) => {
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        text += chunk;
        if (chunk.includes("event: state")) events.push(chunk);
      });
    });
    await expect.poll(() => text, { timeout: 3000 }).toContain(": connected");
    await act("task.add", { title: "Water the plants" });
    await act("sync.run");
    await expect.poll(() => events.length, { timeout: 5000 }).toBe(1);
    await new Promise((r) => setTimeout(r, 600));
    expect(events).toHaveLength(1);
    const data = events[0]!.split("\n").find((l) => l.startsWith("data: "))!;
    expect((JSON.parse(data.slice(6)) as { schemaVersion: number }).schemaVersion).toBe(1);
    req.destroy();
  });

  it("returns 405 for anything but GET", async () => {
    const url = await start();
    for (const method of ["POST", "PUT", "DELETE"]) {
      const res = await fetch(`${url}/api/state`, { method });
      expect(res.status, method).toBe(405);
    }
    const status = await new Promise<number>((done, fail) => {
      const req = request({ host: "127.0.0.1", port: running!.port, path: "/", method: "POST" }, (res) => {
        res.resume();
        done(res.statusCode ?? 0);
      });
      req.on("error", fail);
      req.end("x");
    });
    expect(status).toBe(405);
  });

  it("refuses port 8080", async () => {
    await expect(startServer({ port: 8080 })).rejects.toThrow(/8080/);
    const out: string[] = [];
    const code = await runCli(["serve", "--port", "8080"], { write: (s) => out.push(s), json: false });
    expect(code).toBe(2);
    expect(out.join("\n")).toContain("8080");
  });

  describe("a busy port", () => {
    async function blocker(): Promise<{ port: number; close: () => Promise<void> }> {
      const taken = await startServer({ port: 0, web: join(box.work, "missing-web") });
      return { port: taken.port, close: taken.close };
    }

    it("moves up to the next free port when it may search", async () => {
      const busy = await blocker();
      try {
        running = await startServer({ port: busy.port, searchUpTo: busy.port + 8, web: join(box.work, "missing-web") });
        expect(running.port).toBeGreaterThan(busy.port);
        expect(running.port).toBeLessThanOrEqual(busy.port + 8);
      } finally {
        await busy.close();
      }
    });

    it("fails with a clear message when no port in the range is free", async () => {
      const busy = await blocker();
      try {
        await expect(startServer({ port: busy.port, searchUpTo: busy.port, web: join(box.work, "missing-web") })).rejects.toThrow(/already in use/);
      } finally {
        await busy.close();
      }
    });

    it("keeps to the asked port when --port is given, and says so", async () => {
      const busy = await blocker();
      try {
        const out: string[] = [];
        const code = await runCli(["serve", "--port", String(busy.port)], { write: (s) => out.push(s), json: false });
        expect(code).toBe(2);
        expect(out.join("\n")).toContain(`Port ${busy.port} is already in use`);
      } finally {
        await busy.close();
      }
    });

    it("never lands on 8080 while searching", async () => {
      await expect(startServer({ port: 8080, searchUpTo: 8085 })).rejects.toThrow(/8080/);
    });
  });
});
