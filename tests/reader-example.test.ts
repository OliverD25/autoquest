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
