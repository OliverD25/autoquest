import { randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export function dataHome(): string {
  return process.env.AUTOQUEST_HOME || join(homedir(), ".autoquest");
}

export async function readText(file: string): Promise<string | null> {
  try {
    return await readFile(join(dataHome(), file), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function readJson(file: string): Promise<unknown | null> {
  const text = await readText(file);
  return text === null ? null : JSON.parse(text);
}

export async function writeTextAtomic(file: string, text: string): Promise<void> {
  const target = join(dataHome(), file);
  await mkdir(dirname(target), { recursive: true });
  const temp = `${target}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, text, "utf8");
    await rename(temp, target);
  } catch (err) {
    await rm(temp, { force: true });
    throw err;
  }
}

export async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  await writeTextAtomic(file, `${JSON.stringify(value, null, 2)}\n`);
}

export async function appendText(file: string, text: string): Promise<void> {
  const target = join(dataHome(), file);
  await mkdir(dirname(target), { recursive: true });
  await appendFile(target, text, "utf8");
}
