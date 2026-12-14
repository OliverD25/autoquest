import { mkdir, open, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { dataHome } from "./data-home.js";

const LOCK_FILE = "autoquest.lock";
const STALE_AFTER_MS = 30_000;
const GIVE_UP_AFTER_MS = 5_000;
const RETRY_EVERY_MS = 25;

type LockInfo = { pid: number; time: number };

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

async function isStale(path: string): Promise<boolean> {
  let info: LockInfo;
  try {
    info = JSON.parse(await readFile(path, "utf8")) as LockInfo;
  } catch {
    // Missing, or half-written because the owner is between creating and writing it.
    return false;
  }
  if (Date.now() - info.time > STALE_AFTER_MS) return true;
  return !pidAlive(info.pid);
}

export async function withDataLock<T>(fn: () => Promise<T>): Promise<T> {
  const home = dataHome();
  await mkdir(home, { recursive: true });
  const path = join(home, LOCK_FILE);
  const started = Date.now();
  for (;;) {
    try {
      const handle = await open(path, "wx");
      const info: LockInfo = { pid: process.pid, time: Date.now() };
      await handle.writeFile(JSON.stringify(info));
      await handle.close();
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      if (await isStale(path)) {
        await rm(path, { force: true });
        continue;
      }
      if (Date.now() - started > GIVE_UP_AFTER_MS) {
        throw new Error(`the data folder is locked by another command (${path})`, { cause: err });
      }
      await new Promise((r) => setTimeout(r, RETRY_EVERY_MS));
    }
  }
  try {
    return await fn();
  } finally {
    await rm(path, { force: true });
  }
}
