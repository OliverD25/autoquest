# Write a reader

A reader is one source of facts for the sync. The built-in readers are git history, plan files, merged pull requests and Notion cards. You can add your own: for example a file, a web page or a tool you use. A reader turns real facts into events. The engine gives the XP.

The contract is in `src/readers/contract.ts`. The list of readers is `src/readers/index.ts`. A new source is one line there.

## The contract

A reader is an object with these parts:

- `id`: a short stable name. It is the key of the reader's notes in `readers.json`.
- `title` and `needs`: plain words for `autoquest reader list`. `needs` says what must be there for the reader to work.
- `available(ctx)`: says whether the reader can run now. Return `{ on: false, reason }` when something is missing, for example a token. A reader that is off is normal: the sync adds one calm line to its notes and goes on.
- `appliesTo(project)` (optional): return false when the project has nothing this reader needs, for example no link. Then the reader neither runs nor complains for that project.
- `read(project, ctx)`: reads one tracked project and returns `{ events, notes, apply }`.
- `core` (optional): only for the built-in readers that read the project's own folder. When a core reader fails, the project is listed as skipped. A new reader is not core.

`ctx` gives you `run` (starts a program with an argument list, never a shell string), `fetch`, `env`, the time `now`, `since` (the date of the last sync, or null) and `readJson` and `writeJson` for the data home. Use these and not the real `fetch` or the real environment, so a test can replace them with fakes (`setOutsideForTests` in `src/readers/outside.ts`).

## The rules

1. **Read only what belongs to a tracked project.** AutoQuest reads only what the owner named. To read a file of the project, use `readTrackedFile` from `src/core/path-guard.ts`. It refuses any path that leaves the project folder, also through a link. Never scan the disk or an account to find things. The lint rule for `src/readers` forbids `fs` and `child_process` for this reason.
2. **Give every event a stable id.** The same real fact must always give the same id, for example `checklist:<project>:<hash of the text>`. The engine counts an id once, so a second sync never gives the XP twice.
3. **The first run gives nothing for old facts.** When the reader has no notes yet, it remembers what is already there and returns no events for it. Only facts that appear later count. This keeps a stranger's old history from becoming a pile of free XP. Say so in a note.
4. **Save notes only in `apply`.** `apply` runs only in a real sync. A dry run (`--dry-run`) must not write anything, so do not write in `read`. Use `readProjectState` and `saveProjectState` from `src/readers/store.ts`: they keep your notes per project in `readers.json`.
5. **A failure is a note.** If something goes wrong, throw an `Error` with a short plain message, or return a note. The sync catches it, adds `reader <id> failed for <project>: <message>` to the notes and goes on with the other projects. Never put a token or a secret in a message.
6. **Events use a kind that exists.** `kind` is one of the values in `src/core/events.ts`. The XP for each kind is in `src/core/scoring.ts`. A new kind is a change to the engine, not to a reader.

## A complete small reader

It lives in `examples/reader-example/checklist-reader.ts` and it is checked by `pnpm typecheck`. Every line `- [x] text` in `docs/checklist.md` of a tracked project is one finished task.

```ts
import { createHash } from "node:crypto";
import { readTrackedFile } from "../../src/core/path-guard.js";
import type { GameEvent } from "../../src/core/events.js";
import type { Reader } from "../../src/readers/contract.js";
import { readProjectState, saveProjectState } from "../../src/readers/store.js";

const FILE = "docs/checklist.md";
const DONE_LINE = /^\s*[-*]\s+\[[xX]\]\s+(.+?)\s*$/;

/** The done lines of the file. The id comes from the text, so the same line always gives the same id. */
export function doneItems(text: string): Map<string, string> {
  const items = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const title = DONE_LINE.exec(line)?.[1];
    if (title) items.set(createHash("sha1").update(title).digest("hex").slice(0, 12), title.slice(0, 120));
  }
  return items;
}

/** An example reader: every checked line in docs/checklist.md of a tracked project is one finished task. */
export const checklistReader: Reader = {
  id: "checklist",
  title: "Checklist file",
  needs: 'A file docs/checklist.md in the project folder, with lines like "- [x] Write the intro".',
  async available() {
    return { on: true };
  },
  async read(project, ctx) {
    // Reads only inside the tracked project's folder. The path guard refuses anything that leaves it.
    const text = await readTrackedFile(project.id, FILE);
    if (text === null) return { events: [], notes: [] };
    const items = doneItems(text);
    const saved = await readProjectState(ctx, "checklist", project.id);
    const known = Array.isArray(saved?.known) ? new Set(saved.known.map(String)) : null;
    // First run: remember what is done now and give nothing for it. Old facts earn no XP.
    const fresh = known === null ? [] : [...items].filter(([id]) => !known.has(id));
    const events: GameEvent[] = fresh.map(([id, title]) => ({
      id: `checklist:${project.id}:${id}`,
      projectId: project.id,
      kind: "queue_task_done",
      at: ctx.now.toISOString(),
      title,
      data: { source: FILE },
    }));
    return {
      events,
      notes: known === null ? [`${project.id}: checked lines in ${FILE} are remembered and give nothing. New ones count.`] : [],
      // Runs only in a real sync. A dry run never saves what the reader remembers.
      apply: () => saveProjectState(ctx, "checklist", project.id, { known: [...new Set([...(known ?? []), ...items.keys()])].sort() }),
    };
  },
};
```

To use it, import it in `src/readers/index.ts` and add it to the list:

```ts
export const readers: Reader[] = [gitReader, recordsReader, githubPrReader, notionReader, checklistReader];
```

## Its test

The test is `tests/reader-example.test.ts`. It puts the reader into the list for one test, runs real syncs in a temporary data home, and checks the rules: nothing on the first sync, one event for a new checked line, the same id never counts twice, a dry run saves nothing, and a project without the file gives no error.

```ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadEvents } from "../src/core/event-log.js";
import { readers } from "../src/readers/index.js";
import { checklistReader, doneItems } from "../examples/reader-example/checklist-reader.js";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";
import { NOW, syncData, trackedRepo } from "./reader-helpers.js";

const box = useSandbox();

const checklist = (...lines: string[]) => `# Checklist\n${lines.join("\n")}\n`;
function writeChecklist(dir: string, text: string) {
  mkdirSync(join(dir, "docs"), { recursive: true });
  writeFileSync(join(dir, "docs", "checklist.md"), text);
}

describe("the example reader (docs/guides/write-a-reader.md)", () => {
  it("finds only checked lines and gives the same id for the same text", () => {
    const a = doneItems(checklist("- [x] Write the intro", "- [ ] Not yet", "* [X] Add a picture"));
    expect([...a.values()]).toEqual(["Write the intro", "Add a picture"]);
    expect([...doneItems(checklist("- [x] Write the intro")).keys()]).toEqual([...a.keys()].slice(0, 1));
  });

  it("gives nothing on the first sync, then one event per new checked line, once, only in a real sync", async () => {
    readers.push(checklistReader);
    try {
      const dir = await trackedRepo(box, "made-up-site", {});
      writeChecklist(dir, checklist("- [x] Old item", "- [ ] Open item"));

      const first = await act("sync.run", {}, false, NOW);
      expect(syncData(first).notes.some((n) => n.includes("remembered and give nothing"))).toBe(true);
      expect((await loadEvents()).filter((e) => e.id.startsWith("checklist:"))).toEqual([]);

      writeChecklist(dir, checklist("- [x] Old item", "- [x] Open item"));
      const before = readHomeJson(box, "readers.json");
      const dry = await act("sync.run", {}, true, NOW);
      expect(dry.exitCode).toBe(0);
      expect(readHomeJson(box, "readers.json")).toEqual(before);
      expect((await loadEvents()).filter((e) => e.id.startsWith("checklist:"))).toEqual([]);

      await act("sync.run", {}, false, NOW);
      const events = (await loadEvents()).filter((e) => e.id.startsWith("checklist:"));
      expect(events.map((e) => [e.kind, e.title, e.projectId])).toEqual([["queue_task_done", "Open item", "made-up-site"]]);

      await act("sync.run", {}, false, NOW);
      expect((await loadEvents()).filter((e) => e.id.startsWith("checklist:"))).toHaveLength(1);
      expect(homeHas(box, "readers.json")).toBe(true);
    } finally {
      readers.splice(readers.indexOf(checklistReader), 1);
    }
  });

  it("a project without the file gives no events and no error", async () => {
    readers.push(checklistReader);
    try {
      await trackedRepo(box, "no-checklist", {});
      const result = await act("sync.run", {}, false, NOW);
      expect(result.exitCode).toBe(0);
      expect(syncData(result).skipped).toEqual([]);
    } finally {
      readers.splice(readers.indexOf(checklistReader), 1);
    }
  });
});
```

Run it with:

```
pnpm vitest run tests/reader-example.test.ts
```
