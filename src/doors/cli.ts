import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Command, CommanderError } from "commander";
import type { ActionEntry } from "../core/action.js";
import { cliPathOf, kebab } from "../core/cli-names.js";
import { registry } from "../core/registry.js";
import { formatHuman } from "../core/result.js";
import { runAction } from "../core/run.js";

type Io = { write: (text: string) => void; json: boolean };

function addCommand(root: Command, entry: ActionEntry, io: Io, setExit: (n: number) => void) {
  const parts = cliPathOf(entry);
  const leaf = parts.pop() as string;
  let parent = root;
  for (const group of parts) {
    parent =
      parent.commands.find((c) => c.name() === group) ?? parent.command(group).description(`${group} commands`);
  }
  const cmd = parent.command(leaf, { isDefault: entry.isDefault === true }).description(entry.description);
  const keys = Object.keys(entry.input.shape);
  for (const key of keys) {
    const field = entry.input.shape[key];
    const note = field?.isOptional() ? "" : " (required)";
    cmd.option(`--${kebab(key)} <value>`, `${field?.description ?? key}${note}`);
  }
  if (entry.positional) cmd.argument("[value]", `same as --${kebab(entry.positional)}`);
  cmd.option("--json", "print JSON (default when stdout is not a terminal)");
  if (entry.changesData) cmd.option("--dry-run", "show the changes without saving them");
  cmd.action(async (...args: unknown[]) => {
    const opts = (entry.positional ? args[1] : args[0]) as Record<string, unknown>;
    const { json, dryRun, ...input } = opts;
    if (entry.positional && typeof args[0] === "string") input[entry.positional] ??= args[0];
    const { result, exitCode } = await runAction(entry, input, { dryRun: dryRun === true, door: "cli" });
    const asJson = json === true || io.json;
    io.write(asJson ? JSON.stringify(result) : formatHuman(result));
    setExit(exitCode);
  });
}

export function buildProgram(io: Io, setExit: (n: number) => void, entries: ActionEntry[] = registry): Command {
  const program = new Command("autoquest")
    .description("A game layer over your real software projects")
    .exitOverride()
    .configureOutput({ writeOut: (s) => io.write(s.trimEnd()), writeErr: (s) => io.write(s.trimEnd()) });
  for (const entry of entries) addCommand(program, entry, io, setExit);
  return program;
}

export async function runCli(argv: string[], io: Io): Promise<number> {
  let exit = 0;
  const program = buildProgram(io, (n) => (exit = n));
  program.commands.forEach((c) => c.exitOverride());
  program.commands.forEach((c) => c.commands.forEach((s) => s.exitOverride()));
  try {
    await program.parseAsync(argv, { from: "user" });
  } catch (err) {
    if (err instanceof CommanderError) return err.exitCode;
    throw err;
  }
  return exit;
}

function isMain(): boolean {
  const script = process.argv[1];
  if (!script) return false;
  return import.meta.url === pathToFileURL(realpathSync(script)).href;
}

if (isMain()) {
  const code = await runCli(process.argv.slice(2), {
    write: (s) => console.log(s),
    json: !process.stdout.isTTY,
  });
  process.exitCode = code;
}
