import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);

/** Runs a program with an argument list, never a shell string. Readers get it through their context so tests can fake it. */
export async function runCommand(file: string, args: string[], options?: { cwd?: string }): Promise<{ stdout: string }> {
  const { stdout } = await exec(file, args, { cwd: options?.cwd, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  return { stdout };
}
