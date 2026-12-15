import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { ActionEntry } from "../core/action.js";
import { registry } from "../core/registry.js";
import { runAction } from "../core/run.js";
import { INSTRUCTIONS } from "./instructions.js";

export type McpTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown> & { type: "object" };
  entry: ActionEntry;
};

export const toolNameOf = (entry: ActionEntry) => entry.name.replace(/\./g, "_");

export function buildTools(entries: ActionEntry[] = registry): McpTool[] {
  return entries.map((entry) => {
    const schema = z.toJSONSchema(entry.input, { io: "input" }) as Record<string, unknown>;
    delete schema.$schema;
    const properties = { ...(schema.properties as Record<string, unknown> | undefined) };
    if (entry.changesData) {
      properties.dry_run = { type: "boolean", description: "show the changes without saving them" };
    }
    return {
      name: toolNameOf(entry),
      description: entry.description,
      inputSchema: { ...schema, type: "object", properties },
      entry,
    };
  });
}

export async function callTool(tool: McpTool, args: Record<string, unknown> | undefined) {
  const { dry_run: dryRun, ...input } = args ?? {};
  const { result } = await runAction(tool.entry, input, { dryRun: dryRun === true, door: "mcp" });
  return { content: [{ type: "text" as const, text: JSON.stringify(result) }], isError: !result.ok };
}

export function createServer(entries: ActionEntry[] = registry): Server {
  const tools = buildTools(entries);
  const server = new Server(
    { name: "autoquest", version: "1.0.0" },
    { capabilities: { tools: {} }, instructions: INSTRUCTIONS },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const tool = tools.find((t) => t.name === request.params.name);
    if (!tool) {
      return { content: [{ type: "text" as const, text: `unknown tool: ${request.params.name}` }], isError: true };
    }
    return callTool(tool, request.params.arguments);
  });
  return server;
}

function isMain(): boolean {
  const script = process.argv[1];
  if (!script) return false;
  return import.meta.url === pathToFileURL(realpathSync(script)).href;
}

if (isMain()) {
  await createServer().connect(new StdioServerTransport());
  console.error("autoquest MCP server ready on stdio");
}
