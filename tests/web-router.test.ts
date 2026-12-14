import { describe, expect, it } from "vitest";
import { focusHash, groupHref, parseWorldTarget, projectHref, resolveFocus, worldHash } from "../web/src/router.js";

const groups = [{ id: "software" }, { id: "health" }];
const projects = [{ id: "demo-shop", group: "software" }, { id: "morning-runs", group: "health" }];

describe("world addresses", () => {
  it("reads the life map, a group and a project", () => {
    expect(parseWorldTarget("#/world")).toEqual({ kind: "life" });
    expect(parseWorldTarget("#/world/group/software")).toEqual({ kind: "group", id: "software" });
    expect(parseWorldTarget("#/world/project/demo-shop")).toEqual({ kind: "project", id: "demo-shop" });
    expect(parseWorldTarget("#/world/project/demo-shop/")).toEqual({ kind: "project", id: "demo-shop" });
  });

  it("treats anything else as the life map", () => {
    for (const hash of ["", "#/", "#/world/", "#/world/other/x", "#/world/project/", "#/world/project/a/b", "#/world/project/%E0%A4%A"]) {
      expect(parseWorldTarget(hash), hash).toEqual({ kind: "life" });
    }
  });

  it("builds an address that reads back, ids with odd characters included", () => {
    expect(projectHref("demo-shop")).toBe("#/world/project/demo-shop");
    expect(groupHref("software")).toBe("#/world/group/software");
    expect(worldHash({ kind: "life" })).toBe("#/world");
    for (const id of ["a b", "x/y", "ü?#", "100%"]) expect(parseWorldTarget(projectHref(id))).toEqual({ kind: "project", id });
  });

  it("gives the address of a zoom level", () => {
    expect(focusHash({ level: "life" })).toBe("#/world");
    expect(focusHash({ level: "group", groupId: "health" })).toBe("#/world/group/health");
    expect(focusHash({ level: "project", groupId: "health", projectId: "morning-runs" })).toBe("#/world/project/morning-runs");
  });

  it("zooms to a known group or project, and to the life map for an unknown id", () => {
    expect(resolveFocus({ kind: "group", id: "health" }, groups, projects)).toEqual({ level: "group", groupId: "health" });
    expect(resolveFocus({ kind: "project", id: "demo-shop" }, groups, projects)).toEqual({ level: "project", groupId: "software", projectId: "demo-shop" });
    expect(resolveFocus({ kind: "group", id: "nope" }, groups, projects)).toEqual({ level: "life" });
    expect(resolveFocus({ kind: "project", id: "nope" }, groups, projects)).toEqual({ level: "life" });
    expect(resolveFocus({ kind: "project", id: "demo-shop" }, [], projects)).toEqual({ level: "life" });
    expect(resolveFocus({ kind: "life" }, groups, projects)).toEqual({ level: "life" });
  });
});
