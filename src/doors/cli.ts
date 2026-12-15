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
    io.write(asJson ? JSON.stringify(result) : result.ok && entry.human && !result.dry_run ? entry.human(result) : formatHuman(result));
    setExit(exitCode);
  });
}

/** `serve` is a long-running command, not a registry action: it changes nothing and has no JSON result. */
function addServeCommand(root: Command, io: Io, setExit: (n: number) => void) {
  root
    .command("serve")
    .description("Show the game on a web screen (read-only)")
    .option("--port <number>", "port to listen on (default: the first free one from 8090 to 8099)")
    .option("--host <address>", "address to listen on; anything but 127.0.0.1 opens the game data to the network", "127.0.0.1")
    .option("--web <dir>", "folder with the built screen (default: dist/web next to the CLI)")
    .action(async (opts: { port?: string; host: string; web?: string }) => {
      const explicit = opts.port !== undefined;
      const port = explicit ? Number(opts.port) : 8090;
      if (!Number.isInteger(port) || port < 0 || port > 65535) {
        io.write(`Not a port number: ${opts.port}`);
        return setExit(2);
      }
      const { startServer, LAST_DEFAULT_PORT } = await import("./serve.js");
      if (!["127.0.0.1", "localhost", "::1"].includes(opts.host)) {
        io.write(`Warning: listening on ${opts.host}. Your game data becomes reachable from the network.`);
      }
      let running;
      try {
        running = await startServer({ port, host: opts.host, web: opts.web, searchUpTo: explicit ? undefined : LAST_DEFAULT_PORT });
      } catch (err) {
        io.write(err instanceof Error ? err.message : String(err));
        return setExit(2);
      }
      const shown = running.host.includes(":") ? `[${running.host}]` : running.host;
      if (!explicit && running.port !== port) io.write(`Port ${port} is busy, so the screen uses port ${running.port}.`);
      io.write(`AutoQuest screen: http://${shown}:${running.port}${running.web === null ? " (the screen is not built yet, showing a placeholder)" : ""}`);
      io.write("Press Ctrl+C to stop.");
      await new Promise<void>((done) => {
        const stop = () => void running.close().then(done);
        process.once("SIGINT", stop);
        process.once("SIGTERM", stop);
      });
    });
}

export function buildProgram(io: Io, setExit: (n: number) => void, entries: ActionEntry[] = registry): Command {
  const program = new Command("autoquest")
    .description("A game layer over your real software projects")
    .exitOverride()
    .configureOutput({ writeOut: (s) => io.write(s.trimEnd()), writeErr: (s) => io.write(s.trimEnd()) });
  for (const entry of entries) addCommand(program, entry, io, setExit);
  addServeCommand(program, io, setExit);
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
