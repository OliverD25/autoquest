import { createReadStream, existsSync, realpathSync, statSync, watch, type FSWatcher } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, extname, join, relative, resolve, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { dataHome } from "../core/data-home.js";
import { WORLD } from "../core/world.js";
import { looksAnswer } from "./looks-route.js";

const STATE_FILE = "state.json";
export const DEFAULT_PORT = 8090;
export const RESERVED_PORT = 8080;
export const LAST_DEFAULT_PORT = 8099;
const HEARTBEAT_MS = 25_000;
const POLL_MS = 2_000;
const DEBOUNCE_MS = 100;

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".map": "application/json; charset=utf-8",
};

export type ServeOptions = {
  port?: number;
  /** When the port is in use or not allowed, try the next ports up to this one. Without it the first failure ends the start. */
  searchUpTo?: number;
  host?: string;
  /** The built web folder. Default: `web` next to the compiled doors folder. */
  web?: string;
  /** The sealed looks pack. Default: packs/looks.pack at the repo root. */
  pack?: string;
  /** Where a problem with the pack is told, once per kind of problem. Default: stderr. */
  warn?: (line: string) => void;
  heartbeatMs?: number;
  pollMs?: number;
};

export type RunningServer = { server: Server; port: number; host: string; web: string | null; close: () => Promise<void> };

/** The built screen: `web` next to the compiled doors folder, else `dist/web` of the repo (a run from source with tsx). */
export function webDirFor(doorsDir: string): string {
  const beside = resolve(doorsDir, "..", "web");
  const inRepo = resolve(doorsDir, "..", "..", "dist", "web");
  return !existsSync(beside) && existsSync(inRepo) ? inRepo : beside;
}

export function defaultWebDir(): string {
  return webDirFor(dirname(fileURLToPath(import.meta.url)));
}

function sendJson(res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra });
  res.end(JSON.stringify(body));
}

async function readStateText(): Promise<string | null> {
  try {
    return await readFile(join(dataHome(), STATE_FILE), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function placeholderPage(): Promise<string> {
  let line = "No game state yet. Run <code>autoquest sync run</code> to build it.";
  try {
    const text = await readStateText();
    if (text !== null) {
      const player = (JSON.parse(text) as { player?: { level?: unknown; xp?: unknown } }).player;
      if (typeof player?.level === "number" && typeof player.xp === "number") {
        line = `Player level <strong>${escapeHtml(String(player.level))}</strong>, <strong>${escapeHtml(String(player.xp))}</strong> XP.`;
      }
    }
  } catch {
    line = "The state file could not be read. Run <code>autoquest sync run</code> again.";
  }
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>AutoQuest</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{background:#0b0f14;color:#9fe8c4;font-family:ui-monospace,Consolas,monospace;margin:3rem auto;max-width:36rem;padding:0 1rem}code{color:#fff}</style>
</head><body><h1>AutoQuest</h1>
<p>The screen is not built yet. Run <code>pnpm build</code> first.</p>
<p>${line}</p>
<p>The data is at <a href="/api/state">/api/state</a>.</p>
</body></html>
`;
}

/** Maps a URL path to a file inside `root`, or null when it would leave the folder. */
function safeFile(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const candidate = resolve(root, `.${decoded.startsWith("/") ? decoded : `/${decoded}`}`);
  const rel = relative(root, candidate);
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  try {
    const real = realpathSync(candidate);
    const realRel = relative(realpathSync(root), real);
    if (realRel.startsWith("..") || isAbsolute(realRel)) return null;
    return real;
  } catch {
    return candidate;
  }
}

function serveStatic(root: string, urlPath: string, res: ServerResponse): void {
  const file = safeFile(root, urlPath === "/" ? "/index.html" : urlPath);
  if (file === null) return sendJson(res, 403, { error: "forbidden", message: "That path is outside the web folder." });
  let info;
  try {
    info = statSync(file);
  } catch {
    return sendJson(res, 404, { error: "not_found", message: "No such file." });
  }
  if (!info.isFile()) return sendJson(res, 404, { error: "not_found", message: "No such file." });
  res.writeHead(200, {
    "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
    "content-length": info.size,
    "x-content-type-options": "nosniff",
    "cache-control": "no-cache",
  });
  createReadStream(file).on("error", () => res.destroy()).pipe(res);
}

/** Tells every connected stream when state.json changes on disk: one write, one event. */
function createStateWatcher(pollMs: number, heartbeatMs: number) {
  const clients = new Set<ServerResponse>();
  let signature: string | null = null;
  let timer: NodeJS.Timeout | undefined;
  let watcher: FSWatcher | undefined;

  const signatureOf = async () => {
    try {
      const s = await stat(join(dataHome(), STATE_FILE));
      return `${s.mtimeMs}:${s.size}:${s.ino}`;
    } catch {
      return null;
    }
  };

  const check = async () => {
    const next = await signatureOf();
    if (next === signature) return;
    signature = next;
    if (next === null || clients.size === 0) return;
    let text: string | null;
    try {
      text = await readStateText();
      if (text !== null) JSON.parse(text);
    } catch {
      return;
    }
    if (text === null) return;
    const payload = `event: state\ndata: ${JSON.stringify(JSON.parse(text))}\n\n`;
    for (const res of clients) res.write(payload);
  };

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void check(), DEBOUNCE_MS);
  };

  const poll = setInterval(() => void check(), pollMs);
  const beat = setInterval(() => {
    for (const res of clients) res.write(": heartbeat\n\n");
  }, heartbeatMs);
  poll.unref();
  beat.unref();
  void signatureOf().then((s) => {
    signature ??= s;
  });
  try {
    const dir = dataHome();
    if (existsSync(dir)) {
      watcher = watch(dir, (_event, name) => {
        if (name === null || String(name) === STATE_FILE) schedule();
      });
      watcher.on("error", () => watcher?.close());
    }
  } catch {
    watcher = undefined;
  }

  return {
    add(res: ServerResponse) {
      clients.add(res);
      res.on("close", () => clients.delete(res));
    },
    close() {
      clearTimeout(timer);
      clearInterval(poll);
      clearInterval(beat);
      watcher?.close();
      for (const res of clients) res.end();
      clients.clear();
    },
  };
}

export async function startServer(options: ServeOptions = {}): Promise<RunningServer> {
  const port = options.port ?? DEFAULT_PORT;
  const host = options.host ?? "127.0.0.1";
  if (port === RESERVED_PORT) {
    throw new Error("Port 8080 is not used here: this PC keeps it for another program. Pick another port, for example 8090.");
  }
  const requested = options.web ?? defaultWebDir();
  const web = existsSync(requested) && statSync(requested).isDirectory() ? realpathSync(requested) : null;
  const watcher = createStateWatcher(options.pollMs ?? POLL_MS, options.heartbeatMs ?? HEARTBEAT_MS);
  const warn = options.warn ?? ((line: string) => console.error(line));
  const told = new Set<string>();

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "GET") {
      return sendJson(res, 405, { error: "method_not_allowed", message: "This screen only shows the game. Use GET." }, { allow: "GET" });
    }
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (path === "/api/state") {
      const text = await readStateText();
      if (text === null) {
        return sendJson(res, 404, { error: "no_state", message: "There is no state yet.", hint: "Run `autoquest sync run`." });
      }
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return void res.end(text);
    }
    if (path === "/api/world") return sendJson(res, 200, { world: WORLD });
    if (path === "/api/looks") {
      const answer = looksAnswer(await readStateText(), options.pack);
      if (answer.status !== 200 && !told.has(answer.body.message)) {
        told.add(answer.body.message);
        warn(`AutoQuest looks: ${answer.body.message}`);
      }
      return sendJson(res, answer.status, answer.body);
    }
    if (path === "/api/events") {
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-store",
        connection: "keep-alive",
      });
      res.write(": connected\n\n");
      return watcher.add(res);
    }
    if (path.startsWith("/api/")) return sendJson(res, 404, { error: "not_found", message: "No such route." });
    if (web === null) {
      if (path !== "/") return sendJson(res, 404, { error: "not_found", message: "The screen is not built yet." });
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      return void res.end(await placeholderPage());
    }
    return serveStatic(web, path, res);
  };

  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) sendJson(res, 500, { error: "internal", message: "The server could not answer." });
      else res.destroy();
    });
  });

  const listenOn = (at: number) =>
    new Promise<void>((done, fail) => {
      server.once("error", fail);
      server.listen(at, host, () => {
        server.off("error", fail);
        done();
      });
    });
  const last = Math.max(port, options.searchUpTo ?? port);
  for (let at = port; ; at++) {
    if (at === RESERVED_PORT) continue;
    try {
      await listenOn(at);
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      const busy = code === "EADDRINUSE" || code === "EACCES";
      if (busy && at < last) continue;
      watcher.close();
      if (!busy) throw err;
      const why = code === "EACCES" ? "is not allowed here" : "is already in use";
      throw new Error(last > port ? `No free port from ${port} to ${last}. Pick one with --port.` : `Port ${port} ${why}. Pick another with --port.`, { cause: err });
    }
  }
  const actual = (server.address() as AddressInfo).port;
  return {
    server,
    port: actual,
    host,
    web,
    close: () =>
      new Promise<void>((done) => {
        watcher.close();
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
