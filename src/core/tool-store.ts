import { z } from "zod";
import { readJson, writeJsonAtomic } from "./data-home.js";
import { RuleError } from "./result.js";

const FILE = "tools.json";

export const ruleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("file"), glob: z.string().min(1) }),
  z.object({ kind: z.literal("text"), text: z.string().min(1), in: z.string().min(1).optional() }),
]);

const useSchema = z.object({
  project: z.string().optional(),
  name: z.string().optional(),
  tracked: z.boolean(),
});

const toolSchema = z.object({
  id: z.string(),
  name: z.string(),
  home: z.string(),
  rule: ruleSchema,
  uses: z.array(useSchema),
  createdAt: z.string(),
});

const toolsSchema = z.object({ version: z.literal(1), tools: z.array(toolSchema) });

export type ProofRule = z.infer<typeof ruleSchema>;
export type ToolUse = z.infer<typeof useSchema>;
export type Tool = z.infer<typeof toolSchema>;
export type ToolsFile = z.infer<typeof toolsSchema>;

export async function loadTools(): Promise<ToolsFile> {
  const raw = await readJson(FILE);
  if (raw === null) return { version: 1, tools: [] };
  return toolsSchema.parse(raw);
}

export async function saveTools(file: ToolsFile): Promise<void> {
  await writeJsonAtomic(FILE, file);
}

export function requireTool(file: ToolsFile, id: string): Tool {
  const tool = file.tools.find((t) => t.id === id);
  if (!tool) throw new RuleError("unknown_tool", `No tool with id "${id}".`);
  return tool;
}

export const sameUse = (a: ToolUse, b: ToolUse): boolean =>
  a.project !== undefined ? a.project === b.project : b.project === undefined && a.name?.trim().toLowerCase() === b.name?.trim().toLowerCase();
