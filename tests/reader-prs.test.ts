import { describe, expect, it } from "vitest";
import { loadEvents } from "../src/core/event-log.js";
import { parseRepoLink } from "../src/readers/github-prs.js";
import { setOutsideForTests } from "../src/readers/outside.js";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";
import { LATER, NOW, syncData, trackedRepo } from "./reader-helpers.js";

const box = useSandbox();
const LINK = "https://github.com/acme-co/widget";

type Pr = { number: number; title: string; mergedAt: string; url: string };
function fakeGh(prs: Pr[], state: { calls: string[][] } = { calls: [] }, auth: "ok" | "missing" | "signed-out" = "ok") {
  setOutsideForTests({
    run: async (file, args) => {
      state.calls.push([file, ...args]);
      if (auth === "missing") throw Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" });
      if (args[0] === "auth") {
        if (auth === "signed-out") throw new Error("not logged in");
        return { stdout: "" };
      }
      return { stdout: JSON.stringify(prs) };
    },
  });
  return state;
}
const pr = (number: number, mergedAt: string): Pr => ({ number, title: `Made-up change ${number}`, mergedAt, url: `${LINK}/pull/${number}` });
const prEvents = async () => (await loadEvents()).filter((e) => e.kind === "pr_merged");

describe("parseRepoLink", () => {
  it("takes owner and name from a GitHub link and refuses anything else", () => {
    expect(parseRepoLink("https://github.com/acme-co/widget")).toEqual({ owner: "acme-co", name: "widget" });
    expect(parseRepoLink("https://github.com/acme-co/widget.git")).toEqual({ owner: "acme-co", name: "widget" });
    expect(parseRepoLink("https://github.com/acme-co/widget/pull/3?x=1")).toEqual({ owner: "acme-co", name: "widget" });
    expect(parseRepoLink("https://gitlab.com/acme-co/widget")).toBeNull();
    expect(parseRepoLink("https://github.com/-bad/widget")).toBeNull();
    expect(parseRepoLink(undefined)).toBeNull();
  });
});

describe("pull request reader", () => {
  it("first run gives nothing, a later merged PR gives one event once, and the command is an argument list", async () => {
    await trackedRepo(box, "widget", { repo: LINK });
    const state = fakeGh([pr(1, "2026-12-01T10:00:00Z")]);
    const first = await act("sync.run", {}, false, NOW);
    expect(syncData(first).newEvents).toBe(1); // the one git commit
    expect(await prEvents()).toEqual([]);
    expect(state.calls[1]).toEqual(["gh", "pr", "list", "--repo", "acme-co/widget", "--state", "merged", "--limit", "100", "--json", "number,title,mergedAt,url"]);
    expect(readHomeJson(box, "readers.json")).toEqual({ version: 1, readers: { "github-prs": { widget: { since: NOW.toISOString() } } } });

    fakeGh([pr(2, "2026-12-15T10:00:00Z"), pr(1, "2026-12-01T10:00:00Z")]);
    await act("sync.run", {}, false, LATER);
    const events = await prEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: "pr:acme-co/widget:2", projectId: "widget", at: "2026-12-15T10:00:00.000Z", title: "Made-up change 2", data: { number: 2, url: `${LINK}/pull/2` } });

    await act("sync.run", {}, false, LATER);
    expect(await prEvents()).toHaveLength(1);
  });

  it("is off when gh is missing or signed out, with a plain reason, and the sync goes on", async () => {
    await trackedRepo(box, "widget", { repo: LINK });
    fakeGh([], { calls: [] }, "missing");
    let r = await act("sync.run", {}, false, NOW);
    expect(r.exitCode).toBe(0);
    expect(syncData(r).notes).toContain("reader github-prs is off: the GitHub tool gh is not installed");
    fakeGh([], { calls: [] }, "signed-out");
    r = await act("sync.run", {}, false, LATER);
    expect(syncData(r).notes).toContain("reader github-prs is off: gh is not signed in (run gh auth login)");
    expect(homeHas(box, "readers.json")).toBe(false);
  });

  it("a dry run writes no readers.json, and the first run is still the first run afterwards", async () => {
    await trackedRepo(box, "widget", { repo: LINK });
    fakeGh([pr(1, "2026-12-15T10:00:00Z")]);
    await act("sync.run", {}, true, NOW);
    expect(homeHas(box, "readers.json")).toBe(false);
    await act("sync.run", {}, false, NOW);
    expect(await prEvents()).toEqual([]);
    expect(homeHas(box, "readers.json")).toBe(true);
  });

  it("a failing gh call becomes a note and the other projects go on", async () => {
    await trackedRepo(box, "widget", { repo: LINK });
    await trackedRepo(box, "gadget", { repo: "https://github.com/acme-co/gadget" });
    setOutsideForTests({
      run: async (_f, args) => {
        if (args[0] === "auth") return { stdout: "" };
        if (args.includes("acme-co/widget")) throw new Error("boom");
        return { stdout: "[]" };
      },
    });
    const r = await act("sync.run", {}, false, NOW);
    expect(r.exitCode).toBe(0);
    expect(syncData(r).notes).toContain("reader github-prs failed for widget: gh could not list the merged pull requests of acme-co/widget");
    expect(syncData(r).skipped).toEqual([]);
  });
});
