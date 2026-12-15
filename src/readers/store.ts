import type { ReaderContext } from "./contract.js";

const FILE = "readers.json";

type Bookkeeping = { version: 1; readers: Record<string, Record<string, Record<string, unknown>>> };

async function load(ctx: ReaderContext): Promise<Bookkeeping> {
  const raw = (await ctx.readJson(FILE)) as Partial<Bookkeeping> | null;
  return { version: 1, readers: raw?.readers && typeof raw.readers === "object" ? raw.readers : {} };
}

export async function readProjectState(ctx: ReaderContext, readerId: string, projectId: string): Promise<Record<string, unknown> | null> {
  return (await load(ctx)).readers[readerId]?.[projectId] ?? null;
}

/** Saves one reader's notes for one project. Call it only from `apply`. */
export async function saveProjectState(ctx: ReaderContext, readerId: string, projectId: string, value: Record<string, unknown>): Promise<void> {
  const file = await load(ctx);
  file.readers[readerId] = { ...file.readers[readerId], [projectId]: value };
  await ctx.writeJson(FILE, file);
}
