import { z } from "zod";
import { readJson, writeJsonAtomic } from "./data-home.js";
import { RuleError } from "./result.js";
import { growsId } from "./world.js";

const FILE = "groups.json";

const groupSchema = z.object({ id: z.string(), name: z.string(), addedAt: z.string(), grows: growsId.optional() });
const groupsSchema = z.object({ version: z.literal(1), groups: z.array(groupSchema) });

export type Group = z.infer<typeof groupSchema>;
export type GroupsFile = z.infer<typeof groupsSchema>;

export const DEFAULT_GROUP_ID = "software";

export function defaultGroups(): GroupsFile {
  const addedAt = new Date().toISOString();
  return {
    version: 1,
    groups: [
      { id: "software", name: "Software", addedAt },
      { id: "health", name: "Health", addedAt },
      { id: "life", name: "Life", addedAt },
    ],
  };
}

/** `existed` is false when the file is missing; the first action that saves anything writes the defaults. */
export async function loadGroups(): Promise<{ file: GroupsFile; existed: boolean }> {
  const raw = await readJson(FILE);
  if (raw === null) return { file: defaultGroups(), existed: false };
  return { file: groupsSchema.parse(raw), existed: true };
}

export async function saveGroups(file: GroupsFile): Promise<void> {
  await writeJsonAtomic(FILE, file);
}

export function requireGroup(file: GroupsFile, id: string): Group {
  const group = file.groups.find((g) => g.id === id);
  if (!group) throw new RuleError("unknown_group", `No group with id "${id}".`);
  return group;
}
