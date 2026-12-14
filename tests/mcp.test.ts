import { existsSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { registry } from "../src/core/registry.js";
import { buildTools, callTool, createServer } from "../src/doors/mcp.js";
import { act, useSandbox } from "./helpers.js";

const box = useSandbox();

describe("MCP door", () => {
  it("gives every registry action exactly one tool with a unique name", () => {
    const tools = buildTools();
    expect(tools).toHaveLength(registry.length);
    expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length);
    for (const entry of registry) {
      expect(tools.filter((t) => t.entry === entry)).toHaveLength(1);
    }
    expect(tools.map((t) => t.name)).toContain("project_list");
  });

  it("adds dry_run only to actions that change data", () => {
    for (const t of buildTools()) {
      const props = t.inputSchema.properties as Record<string, unknown>;
      expect("dry_run" in props).toBe(t.entry.changesData);
    }
  });

  it("a changing tool with dry_run writes nothing", async () => {
    const tool = buildTools().find((t) => t.name === "group_add")!;
    const out = await callTool(tool, { name: "Hobbies", dry_run: true });
    const result = JSON.parse(out.content[0]!.text);
    expect(result.ok).toBe(true);
    expect(result.dry_run).toBe(true);
    expect(existsSync(join(box.home, "groups.json"))).toBe(false);
    expect(existsSync(join(box.home, "audit.jsonl"))).toBe(false);
  });

  it("gives the same result as the runner, and marks a failure as an error", async () => {
    const tool = buildTools().find((t) => t.name === "project_list")!;
    const out = await callTool(tool, {});
    const direct = await act("project.list");
    expect(JSON.parse(out.content[0]!.text)).toEqual(direct.result);
    expect(out.isError).toBe(false);

    const bad = await callTool(buildTools().find((t) => t.name === "group_add")!, {});
    expect(bad.isError).toBe(true);
    expect(JSON.parse(bad.content[0]!.text).error.code).toBe("invalid_input");
  });

  it("works end to end over an in-memory transport", async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const server = createServer();
    await server.connect(serverSide);
    const client = new Client({ name: "test", version: "0.0.0" });
    await client.connect(clientSide);
    expect(client.getInstructions()).toContain("AutoQuest");
    const listed = await client.listTools();
    expect(listed.tools).toHaveLength(registry.length);
    const res = (await client.callTool({ name: "project_list", arguments: {} })) as {
      content: { text: string }[];
      isError?: boolean;
    };
    expect(res.isError).toBeFalsy();
    expect(JSON.parse(res.content[0]!.text).ok).toBe(true);
    await client.close();
    await server.close();
  });
});
