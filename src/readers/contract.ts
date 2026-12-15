import type { GameEvent } from "../core/events.js";
import type { TrackedProject } from "../core/tracked.js";
import type { RecordsSnapshot } from "./records/snapshot.js";

export type CommandRunner = (file: string, args: string[], options?: { cwd?: string }) => Promise<{ stdout: string }>;

/** What a reader may use from the outside. Tests replace these with fakes. */
export type Outside = {
  /** Runs a program with an argument list. There is never a shell string. */
  run: CommandRunner;
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
};

export type ReaderContext = Outside & {
  now: Date;
  /** The date the git reader looks back to, or null on the first sync. */
  since: string | null;
  readJson: (file: string) => Promise<unknown | null>;
  writeJson: (file: string, value: unknown) => Promise<void>;
};

export type Availability = { on: boolean; reason?: string };

export type ReadResult = {
  events: GameEvent[];
  notes: string[];
  /** Saves the reader's own bookkeeping. Runs only in a real sync, never in a dry run. */
  apply?: () => Promise<void>;
  /** Only the records reader: the plan files as they are now, for the state. */
  snapshot?: RecordsSnapshot;
};

export type Reader = {
  id: string;
  title: string;
  /** Plain words: what must be there for the reader to work. */
  needs: string;
  /** A core reader reads the project's own folder. When it fails, the project is listed as skipped. */
  core?: boolean;
  /** False when the project has nothing this reader needs (no link), so the reader neither runs nor complains for it. Core readers need no link. */
  appliesTo?: (project: TrackedProject) => boolean;
  available: (ctx: ReaderContext) => Promise<Availability>;
  read: (project: TrackedProject, ctx: ReaderContext) => Promise<ReadResult>;
};
