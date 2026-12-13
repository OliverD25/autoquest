import { describe, expect, it } from "vitest";
import { act, homeHas, readHomeJson, useSandbox } from "./helpers.js";

const box = useSandbox();

type Groups = { groups: Array<{ id: string; name: string }> };

describe("groups", () => {
  it("lists the three default groups without creating the file", async () => {
    const { result } = await act("group.list");
    expect(result.ok && (result.data as Groups).groups.map((g) => g.id)).toEqual(["software", "health", "life"]);
    expect(homeHas(box, "groups.json")).toBe(false);
  });

  it("adds a group and refuses a duplicate", async () => {
    const added = await act("group.add", { name: "Side Hustle" });
    expect(added.exitCode).toBe(0);
    const file = readHomeJson(box, "groups.json") as Groups;
    expect(file.groups.map((g) => g.id)).toEqual(["software", "health", "life", "side-hustle"]);
    expect((await act("group.add", { name: "side hustle" })).exitCode).toBe(2);
    expect((await act("group.add", { name: "Health" })).exitCode).toBe(2);
  });

  it("renames a group and keeps its id", async () => {
    await act("group.rename", { id: "life", name: "Home life" });
    const file = readHomeJson(box, "groups.json") as Groups;
    expect(file.groups.find((g) => g.id === "life")?.name).toBe("Home life");
    expect((await act("group.rename", { id: "nope", name: "X" })).exitCode).toBe(2);
  });

  it("removes an empty group and refuses one that has a project", async () => {
    await act("project.track", { name: "Kitchen", group: "life" });
    const refused = await act("group.remove", { id: "life" });
    expect(refused.exitCode).toBe(2);
    expect(refused.result.ok === false && refused.result.error.code).toBe("group_not_empty");
    expect((await act("group.remove", { id: "health" })).exitCode).toBe(0);
    expect((readHomeJson(box, "groups.json") as Groups).groups.map((g) => g.id)).toEqual(["software", "life"]);
    expect((await act("group.remove", { id: "health" })).exitCode).toBe(2);
  });

  it("--dry-run writes nothing", async () => {
    for (const [name, input] of [
      ["group.add", { name: "Travel" }],
      ["group.rename", { id: "life", name: "Other" }],
      ["group.remove", { id: "health" }],
    ] as const) {
      const { result, exitCode } = await act(name, input, true);
      expect(exitCode).toBe(0);
      expect(result.ok && result.dry_run).toBe(true);
    }
    expect(homeHas(box, "groups.json")).toBe(false);
  });
});
