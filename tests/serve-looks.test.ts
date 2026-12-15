import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writePack } from "../src/core/looks-pack.js";
import { startServer, type RunningServer } from "../src/doors/serve.js";
import { madeUpRecords } from "./helpers-looks.js";
import { makeFolder, useSandbox } from "./helpers.js";

const box = useSandbox();
let running: RunningServer | null = null;
let warnings: string[] = [];

afterEach(async () => {
  await running?.close();
  running = null;
  warnings = [];
});

function writeState(level: number, extra: Record<string, unknown> = {}): void {
  mkdirSync(box.home, { recursive: true });
  const state = {
    schemaVersion: 1,
    player: { level },
    character: { figure: "robot", chosen: true, level, lines: [{ id: "build", name: "Build", source: "stat", level }] },
    projects: [{ id: "p1", grows: "castle", level }],
    ...extra,
  };
  writeFileSync(join(box.home, "state.json"), JSON.stringify(state));
}

async function start(pack: string): Promise<string> {
  running = await startServer({ port: 0, web: join(box.work, "missing-web"), pack, warn: (line) => warnings.push(line) });
  return `http://127.0.0.1:${running.port}`;
}

function packFile(bytes: Buffer = writePack(madeUpRecords())): string {
  const file = join(makeFolder(box, "packs"), "looks.pack");
  writeFileSync(file, bytes);
  return file;
}

type Answer = { levels: Record<string, Record<string, number[]>>; records: Record<string, unknown> };

const levelOf = (id: string) => Number(id.split(":")[2]);

describe("GET /api/looks", () => {
  it("never sends a record above the earned level", async () => {
    writeState(5);
    const url = await start(packFile());
    const res = await fetch(`${url}/api/looks`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as Answer;
    const ids = Object.keys(body.records);
    expect(ids.filter((id) => id.startsWith("figure:")).sort()).toEqual(["engineer", "explorer", "netrunner", "robot"].flatMap((f) => [`figure:${f}:4`, `figure:${f}:5`]).sort());
    expect(ids.filter((id) => id.startsWith("figure:")).every((id) => levelOf(id) <= 5)).toBe(true);
    expect(ids.filter((id) => id.startsWith("item:")).sort()).toEqual(["item:build:1", "item:build:2", "item:build:3"]);
    expect(ids.filter((id) => id.startsWith("extra:"))).toEqual(["extra:castle:5"]);
  });

  it("lets no address raise the limit", async () => {
    writeState(5);
    const url = await start(packFile());
    for (const query of ["?level=40", "?all=1", "?figure=robot&flevel=30", "?spoil=1"]) {
      const body = (await (await fetch(`${url}/api/looks${query}`)).json()) as Answer;
      expect(Object.keys(body.records).every((id) => !id.startsWith("figure:") || levelOf(id) <= 5), query).toBe(true);
      expect(Object.keys(body.records)).toHaveLength(12);
    }
  });

  it("sends more once the state has a higher level, read again on each request", async () => {
    writeState(5);
    const url = await start(packFile());
    const before = (await (await fetch(`${url}/api/looks`)).json()) as Answer;
    writeState(12);
    const after = (await (await fetch(`${url}/api/looks`)).json()) as Answer;
    expect(Object.keys(after.records).length).toBeGreaterThan(Object.keys(before.records).length);
    expect(after.records["figure:robot:12"]).toEqual(madeUpRecords()["figure:robot:12"]);
    expect(after.records["figure:robot:13"]).toBeUndefined();
    expect(after.records["extra:castle:10"]).toBeDefined();
  });

  it("tells which levels have a record, as numbers, without the looks", async () => {
    writeState(0);
    const url = await start(packFile());
    const body = (await (await fetch(`${url}/api/looks`)).json()) as Answer;
    expect(body.records).toEqual({});
    expect(body.levels.figure?.robot).toEqual(Array.from({ length: 37 }, (_, i) => i + 4));
    expect(body.levels.extra?.tower).toEqual([5, 10, 15, 20, 25, 30, 40, 50]);
  });

  it("sends a tool record only up to the highest tool level of the state", async () => {
    writeState(0, { tools: [{ id: "a", name: "A", home: "p1", level: 4, uses: [] }, { id: "b", name: "B", home: "p1", level: 1, uses: [] }] });
    const url = await start(packFile());
    const body = (await (await fetch(`${url}/api/looks`)).json()) as Answer & { levels: { tool: number[] } };
    expect(Object.keys(body.records).filter((id) => id.startsWith("tool:")).sort()).toEqual(["tool:2", "tool:3", "tool:4"]);
    expect(body.levels.tool).toEqual([2, 3, 4, 5, 6, 7, 8]);
    writeState(0, { tools: [{ id: "a", name: "A", home: "p1", level: 1, uses: [] }] });
    const none = (await (await fetch(`${url}/api/looks`)).json()) as Answer;
    expect(Object.keys(none.records).filter((id) => id.startsWith("tool:"))).toEqual([]);
  });

  it("sends nothing when there is no state yet", async () => {
    const url = await start(packFile());
    const body = (await (await fetch(`${url}/api/looks`)).json()) as Answer;
    expect(body.records).toEqual({});
  });

  it("answers a missing pack with a clear line, told once", async () => {
    writeState(12);
    const url = await start(join(box.work, "packs", "nothing.pack"));
    for (let i = 0; i < 2; i++) {
      const res = await fetch(`${url}/api/looks`);
      expect(res.status).toBe(503);
      expect(((await res.json()) as { message: string }).message).toMatch(/No looks pack at .* The screen shows only the public looks\./);
    }
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/^AutoQuest looks: No looks pack at/);
    expect((await fetch(`${url}/api/state`)).status).toBe(200);
  });

  it("answers a changed pack with a clear line", async () => {
    writeState(12);
    const bytes = writePack({ "figure:robot:4": madeUpRecords()["figure:robot:4"] });
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 0x01;
    const url = await start(packFile(bytes));
    const res = await fetch(`${url}/api/looks`);
    expect(res.status).toBe(503);
    expect(((await res.json()) as { message: string }).message).toMatch(/is damaged or was changed/);
    expect(warnings).toHaveLength(1);
  });
});
