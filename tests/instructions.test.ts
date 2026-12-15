import { describe, expect, it } from "vitest";
import { buildTools } from "../src/doors/mcp.js";
import { INSTRUCTIONS, TOOLS_IN_GUIDE } from "../src/doors/instructions.js";

describe("MCP instructions", () => {
  it("are not empty and stay short", () => {
    expect(INSTRUCTIONS.length).toBeGreaterThan(200);
    expect(INSTRUCTIONS.length).toBeLessThan(1800);
  });

  it("name every key tool, and each of those tools exists", () => {
    const names = new Set(buildTools().map((t) => t.name));
    for (const tool of TOOLS_IN_GUIDE) {
      expect(INSTRUCTIONS, tool).toContain(tool);
      expect(names.has(tool), tool).toBe(true);
    }
  });

  it("mention only tools that exist when they look like tool names", () => {
    const names = new Set(buildTools().map((t) => t.name));
    const looksLikeTool = /\b(?:task|win|sync|state|quest|judge|project|group|bounty)_[a-z]+\b/g;
    for (const word of INSTRUCTIONS.match(looksLikeTool) ?? []) expect(names.has(word), word).toBe(true);
  });
});
