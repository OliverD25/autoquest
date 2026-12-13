import { z } from "zod";
import { defineAction, type ActionEntry } from "../action.js";
import { cliPathOf, kebab } from "../cli-names.js";
import { RuleError } from "../result.js";

type JsonField = { type?: string; enum?: unknown[]; description?: string };

const nameOf = (entry: ActionEntry) => cliPathOf(entry).join(" ");

function inputsOf(entry: ActionEntry): Record<string, { type: string; required: boolean; description: string }> {
  const schema = z.toJSONSchema(entry.input, { io: "input" }) as { properties?: Record<string, JsonField>; required?: string[] };
  const out: Record<string, { type: string; required: boolean; description: string }> = {};
  for (const [key, field] of Object.entries(schema.properties ?? {})) {
    const type = field.enum ? field.enum.map(String).join(" | ") : (field.type ?? "string");
    out[key] = { type, required: schema.required?.includes(key) ?? false, description: field.description ?? "" };
  }
  return out;
}

function cliForm(entry: ActionEntry): string {
  const parts = ["autoquest", ...cliPathOf(entry)];
  for (const [key, field] of Object.entries(inputsOf(entry))) {
    const flag = `--${kebab(key)} <${kebab(key)}>`;
    parts.push(field.required ? flag : `[${flag}]`);
  }
  if (entry.changesData) parts.push("[--dry-run]");
  return parts.join(" ");
}

/** The registry is passed as a function because this action is itself one of its entries. */
export function createDescribe(entries: () => ActionEntry[]): ActionEntry {
  return defineAction({
    name: "app.describe",
    cliPath: "describe",
    positional: "command",
    description: "Describe the app and its commands, or one command in detail",
    input: z.object({ command: z.string().min(1).optional().describe('a command, for example "project track"') }),
    risk: "low",
    changesData: false,
    handler(input) {
      const all = entries();
      if (input.command === undefined) {
        const groups: Array<{ name: string; commands: Array<{ name: string; summary: string; risk: string }> }> = [];
        for (const entry of all) {
          const groupName = cliPathOf(entry)[0] ?? "";
          let group = groups.find((g) => g.name === groupName);
          if (!group) groups.push((group = { name: groupName, commands: [] }));
          group.commands.push({ name: nameOf(entry), summary: entry.description, risk: entry.risk });
        }
        return {
          changes: [],
          data: {
            app: "autoquest",
            about: "A game layer over your real projects: progress becomes XP, quests and bosses in one game state file.",
            groups,
            next: "describe <command> for details",
          },
        };
      }
      const wanted = input.command.trim().replace(/[.\s]+/g, " ");
      const entry = all.find((e) => nameOf(e) === wanted);
      if (!entry) throw new RuleError("unknown_command", `No command "${input.command}". Run \`autoquest describe\` for the list.`);
      return {
        changes: [],
        data: {
          name: nameOf(entry),
          summary: entry.description,
          inputs: inputsOf(entry),
          risk: entry.risk,
          changesData: entry.changesData,
          cli: cliForm(entry),
        },
      };
    },
  });
}
