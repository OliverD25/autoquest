import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export function dataHome(): string {
  return process.env.AUTOQUEST_HOME || join(homedir(), ".autoquest");
}

export async function readJson(file: string): Promise<unknown | null> {
  let text: string;
  try {
    text = await readFile(join(dataHome(), file), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
  return JSON.parse(text);
}

export async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  const home = dataHome();
  await mkdir(home, { recursive: true });
  const target = join(home, file);
  const temp = `${target}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    await rename(temp, target);
  } catch (err) {
    await rm(temp, { force: true });
    throw err;
  }
}
