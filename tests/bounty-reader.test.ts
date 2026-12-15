import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { doneNumbers, isWaiting, parseMyTasks, readMyTasks } from "../src/readers/records/my-tasks.js";
import { act, makeFolder, useSandbox } from "./helpers.js";

const box = useSandbox();

const FILE = `# Tasks on you: Made-up app

Next number: 9

## Open

### 7. Let the agent publish the release (one command)

- **State:** Ready
- **Kind:** command · **Added:** 2026-12-10
- **Why:** The release waits for this step.

**Steps**

1. Open a terminal.
2. Paste this line: \`made-up --login\`
   - a note under the step

**Done when:** the release page shows
the new version.

### 8. Put the token into the secret box

- **State:** Wait: task 7
- **Kind:** secret · **Added:** 2026-12-11

**Steps**

1. Type /secrets.

**Done when:** the reader is on.

### 9. Check the screen

- **State:** looks done
- **Kind:** test
- **Wait:** until 2026-12-20
- **Added:** 2026-12-12
`;

describe("my-tasks reader, full tasks", () => {
  it("reads the added date, why, steps, done-when and the wait of each open task", () => {
    const { open, done } = parseMyTasks(FILE);
    expect(done).toBeUndefined();
    expect(open.map((t) => t.number)).toEqual([7, 8, 9]);
    expect(open[0]).toEqual({
      number: 7,
      title: "Let the agent publish the release (one command)",
      state: "Ready",
      kind: "command",
      added: "2026-12-10",
      why: "The release waits for this step.",
      waiting: false,
      steps: "1. Open a terminal.\n2. Paste this line: `made-up --login`\n   - a note under the step",
      doneWhen: "the release page shows the new version.",
    });
    expect(open[1]).toMatchObject({ kind: "secret", added: "2026-12-11", waiting: true, wait: "task 7", steps: "1. Type /secrets.", doneWhen: "the reader is on." });
    expect(open[2]).toMatchObject({ kind: "test", state: "looks done", added: "2026-12-12", waiting: true, wait: "until 2026-12-20" });
    expect(open[2]?.steps).toBeUndefined();
  });

  it("a task is waiting with a Wait line or a state that starts with Wait, also in old snapshots", () => {
    expect(isWaiting({ state: "Ready to test" })).toBe(false);
    expect(isWaiting({ state: "Wait: a date" })).toBe(true);
    expect(isWaiting({ state: "waiting for stage M1" })).toBe(true);
    expect(isWaiting({ state: "Ready", wait: "task 2" })).toBe(true);
  });

  it("reads the numbers of a done list in several shapes", () => {
    const text = [
      "# Done tasks",
      "- 10. Approve the board (added 2026-12-14, done 2026-12-14): yes.",
      "* 6) Run the judge once",
      "- **5.** Approve the plan",
      "- ~~4.~~ Old card",
      "- [x] 3. Checked line",
      "### 11. Choose A or B",
      "#### 12. Older heading",
      "",
      "**Steps**",
      "1. A step line is not a task",
      "2. Neither is this",
      "Some text with 13. inside",
    ].join("\n");
    expect(doneNumbers(text)).toEqual([3, 4, 5, 6, 10, 11, 12]);
    expect(doneNumbers("")).toEqual([]);
  });

  it("joins a Done part of my-tasks.md and the done file; missing files are normal", async () => {
    const dir = makeFolder(box, "made-up-app");
    mkdirSync(join(dir, "docs"));
    await act("project.track", { name: "Made-up app", path: dir });
    expect(await readMyTasks("made-up-app")).toBeNull();
    writeFileSync(join(dir, "docs", "my-tasks.md"), `${FILE}\n## Done\n\n### 2. Old one\n- **State:** done\n`);
    expect((await readMyTasks("made-up-app"))?.done).toEqual([2]);
    writeFileSync(join(dir, "docs", "my-tasks-done.md"), "# Done\n\n- 1. First (done)\n- 2. Old one\n");
    const both = await readMyTasks("made-up-app");
    expect(both?.done).toEqual([1, 2]);
    expect(both?.open).toHaveLength(3);
  });
});
