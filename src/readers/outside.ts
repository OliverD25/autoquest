import { runCommand } from "../core/run-command.js";
import { readJson, writeJsonAtomic } from "../core/data-home.js";
import type { Outside, ReaderContext } from "./contract.js";

const real: Outside = {
  run: runCommand,
  fetch: (input, init) => fetch(input, init),
  env: process.env,
};

let override: Partial<Outside> | null = null;

/** For tests only: replaces the program runner, fetch or the environment of every reader. */
export function setOutsideForTests(fakes: Partial<Outside> | null): void {
  override = fakes;
}

export function makeReaderContext(now: Date, since: string | null): ReaderContext {
  return { ...real, ...override, now, since, readJson, writeJson: writeJsonAtomic };
}
