import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type Hit = { file: string; line: number; reason: string; commit?: string; match?: string };
export type ScanOptions = { history?: boolean; bundle?: boolean };

const SKIPPED_FILES = new Set(["pnpm-lock.yaml"]);
export const ALLOW_FILE = "scripts/personal-data-allow.txt";
const MAX_BLOB_BYTES = 2 * 1024 * 1024;
// Reserved example domains are made-up by definition.
const EXAMPLE_DOMAIN = /@(?:[a-z0-9-]+\.)*example\.(?:com|org|net|test)$/i;
const NOT_A_REAL_PATH = /path\/to|your|example|<|\.\.\./i;
const HEX_ID = /(?<![0-9a-f])[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}(?![0-9a-f])/i;

/** `ok` returns true when the match is fine and must not be reported. */
type Pattern = { reason: string; re: RegExp; ok?: (match: string, line: string) => boolean };

const PATTERNS: Pattern[] = [
  { reason: "a Windows user folder path", re: /[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s<>"'`*{}]+[\\/]/ },
  { reason: "a macOS user folder path", re: /(?:^|[^A-Za-z0-9_.-])\/Users\/[^/\s<>"'`*{}]+\// },
  { reason: "a Linux home folder path", re: /(?:^|[^A-Za-z0-9_.-])\/home\/[^/\s<>"'`*{}]+\// },
  { reason: "a WSL drive path", re: /(?:^|[^A-Za-z0-9_.-])\/mnt\/[a-z]\/[^\s<>"'`*{}]+/, ok: (m) => NOT_A_REAL_PATH.test(m) },
  { reason: "AUTOQUEST_HOME set to an absolute path", re: /AUTOQUEST_HOME=["']?(?:\/|[A-Za-z]:[\\/])/ },
  { reason: "a Notion id", re: HEX_ID, ok: (_m, line) => !/notion/i.test(line) },
  { reason: "a Telegram bot token", re: /(?<![0-9])\d{8,10}:[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/ },
  { reason: "a GitHub token", re: /(?<![A-Za-z0-9_])(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})/ },
];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

type Term = { reason: string; test: (line: string) => boolean };

const slashes = (text: string) => text.toLowerCase().replaceAll("\\", "/");
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Shows the start of a match and its length, never the whole of it, so a secret is not printed. */
export function shorten(text: string): string {
  return `${text.slice(0, 4)}... (${text.length} characters)`;
}

/** Terms from the owner's private data folder: never printed, only counted as "a private term". */
export function loadPrivateTerms(home: string, repoName: string): Term[] {
  const terms: Term[] = [];
  const file = join(home, "private-terms.txt");
  if (existsSync(file)) {
    for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
      const term = raw.trim();
      if (term === "" || term.startsWith("#")) continue;
      const needle = slashes(term);
      terms.push({ reason: "a term from private-terms.txt", test: (l) => slashes(l).includes(needle) });
    }
  }
  const tracked = join(home, "tracked.json");
  if (existsSync(tracked)) {
    try {
      const projects = (JSON.parse(readFileSync(tracked, "utf8")) as { projects?: Array<{ name?: string; path?: string }> }).projects ?? [];
      for (const p of projects) {
        if (typeof p.name === "string" && p.name.length >= 4 && p.name.toLowerCase() !== repoName.toLowerCase()) {
          const re = new RegExp(`(?<![A-Za-z0-9])${escapeRe(p.name)}(?![A-Za-z0-9])`, "i");
          terms.push({ reason: "the name of a tracked project", test: (l) => re.test(l) });
        }
        if (typeof p.path === "string" && p.path.length > 3) {
          const needle = slashes(p.path);
          terms.push({ reason: "the path of a tracked project", test: (l) => slashes(l).includes(needle) });
        }
      }
    } catch {
      // A broken tracked.json only means there are no extra terms.
    }
  }
  return terms;
}

/** One fixed string per line. A line may end with " # reason". Lines that start with # are comments. */
export function loadAllowList(repoDir: string): string[] {
  const file = join(repoDir, ALLOW_FILE);
  if (!existsSync(file)) return [];
  const out: string[] = [];
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (raw.trim() === "" || raw.startsWith("#")) continue;
    const cut = raw.indexOf(" # ");
    const text = (cut === -1 ? raw : raw.slice(0, cut)).trim();
    if (text !== "") out.push(text);
  }
  return out;
}

const isAllowed = (allow: string[], match: string) => allow.some((a) => a.includes(match) || match.includes(a));

export function scanText(file: string, text: string, terms: Term[], allow: string[], commit?: string): Hit[] {
  const hits: Hit[] = [];
  text.split(/\r?\n/).forEach((lineText, i) => {
    const line = i + 1;
    const add = (reason: string, match?: string) => {
      if (match !== undefined && isAllowed(allow, match)) return;
      hits.push({ file, line, reason, ...(commit ? { commit } : {}), ...(match === undefined ? {} : { match: shorten(match) }) });
    };
    for (const p of PATTERNS) {
      const m = p.re.exec(lineText);
      if (m && !(p.ok?.(m[0], lineText) ?? false)) add(p.reason, m[0].trim());
    }
    for (const email of lineText.match(EMAIL) ?? []) {
      if (!email.toLowerCase().startsWith("noreply@") && !EXAMPLE_DOMAIN.test(email)) add("an email address", email);
    }
    for (const t of terms) if (t.test(lineText)) add(t.reason);
  });
  return hits;
}

const looksBinary = (buffer: Buffer) => buffer.subarray(0, 8000).includes(0);

function git(repoDir: string, args: string[], input?: Buffer): Buffer {
  return execFileSync("git", args, { cwd: repoDir, maxBuffer: 1024 * 1024 * 1024, ...(input ? { input } : {}) });
}

function scanWorkingFiles(repoDir: string, terms: Term[], allow: string[]): Hit[] {
  const files = git(repoDir, ["ls-files", "-z"])
    .toString("utf8")
    .split("\0")
    .filter((f) => f !== "" && !SKIPPED_FILES.has(f) && f !== ALLOW_FILE);
  const hits: Hit[] = [];
  for (const file of files) {
    const path = join(repoDir, file);
    if (!existsSync(path)) continue;
    const buffer = readFileSync(path);
    if (!looksBinary(buffer)) hits.push(...scanText(file, buffer.toString("utf8"), terms, allow));
  }
  return hits;
}

/** The oldest commit that brought each blob in, so a finding in history can name its commit. */
function firstCommitOfBlobs(repoDir: string): Map<string, string> {
  const out = git(repoDir, ["log", "--all", "--reverse", "--root", "--no-renames", "--no-abbrev", "--format=@%h", "--raw"]).toString("utf8");
  const first = new Map<string, string>();
  let commit = "";
  for (const line of out.split("\n")) {
    if (line.startsWith("@")) commit = line.slice(1);
    else if (line.startsWith(":")) {
      const blob = line.split("\t")[0]?.split(" ")[3];
      if (blob && !first.has(blob)) first.set(blob, commit);
    }
  }
  return first;
}

/** Every file version in the history, once per blob. Commit messages, author names and author emails are not read. */
function scanHistory(repoDir: string, terms: Term[], allow: string[]): Hit[] {
  const paths = new Map<string, string>();
  for (const line of git(repoDir, ["rev-list", "--all", "--objects"]).toString("utf8").split("\n")) {
    const space = line.indexOf(" ");
    if (space > 0) paths.set(line.slice(0, space), line.slice(space + 1));
  }
  if (paths.size === 0) return [];
  const kinds = git(repoDir, ["cat-file", "--batch-check=%(objectname) %(objecttype)"], Buffer.from(`${[...paths.keys()].join("\n")}\n`))
    .toString("utf8")
    .split("\n");
  const blobs = kinds.filter((k) => k.endsWith(" blob")).map((k) => k.split(" ")[0] as string);
  if (blobs.length === 0) return [];
  const commits = firstCommitOfBlobs(repoDir);
  const stream = git(repoDir, ["cat-file", "--batch"], Buffer.from(`${blobs.join("\n")}\n`));
  const hits: Hit[] = [];
  let at = 0;
  while (at < stream.length) {
    const end = stream.indexOf(0x0a, at);
    if (end === -1) break;
    const [sha = "", , sizeText = "0"] = stream.subarray(at, end).toString("utf8").split(" ");
    const size = Number(sizeText);
    const body = stream.subarray(end + 1, end + 1 + size);
    at = end + 1 + size + 1;
    const file = paths.get(sha) ?? "(unknown path)";
    if (SKIPPED_FILES.has(file) || file === ALLOW_FILE || size > MAX_BLOB_BYTES || looksBinary(body)) continue;
    hits.push(...scanText(file, body.toString("utf8"), terms, allow, (commits.get(sha) ?? "unknown").slice(0, 7)));
  }
  return hits;
}

function scanBundle(repoDir: string, terms: Term[], allow: string[]): Hit[] {
  const root = join(repoDir, "dist", "web");
  if (!existsSync(root)) return [];
  const hits: Hit[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        walk(path);
        continue;
      }
      const buffer = readFileSync(path);
      if (!looksBinary(buffer)) hits.push(...scanText(`dist/web/${path.slice(root.length + 1).replaceAll("\\", "/")}`, buffer.toString("utf8"), terms, allow));
    }
  };
  walk(root);
  return hits;
}

/** `home` is the private data folder with the owner's names. Without it (null) only the patterns run. */
export function scanRepo(repoDir: string, home: string | null, options: ScanOptions = {}): Hit[] {
  const repoName = repoDir.split(/[\\/]/).filter(Boolean).pop() ?? "";
  const terms = home === null ? [] : loadPrivateTerms(home, repoName);
  const allow = loadAllowList(repoDir);
  const hits = scanWorkingFiles(repoDir, terms, allow);
  if (options.history) hits.push(...scanHistory(repoDir, terms, allow));
  if (options.bundle) hits.push(...scanBundle(repoDir, terms, allow));
  return hits;
}

export function countByRule(hits: Hit[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const h of hits) counts.set(h.reason, (counts.get(h.reason) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export function formatHit(h: Hit): string {
  return `${h.file}:${h.line}: ${h.reason}${h.match ? ` [${h.match}]` : ""}${h.commit ? ` (commit ${h.commit})` : ""}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const history = args.includes("--history");
  const bundle = args.includes("--bundle");
  const home = process.env.AUTOQUEST_HOME || null;
  if (home === null) console.log("AUTOQUEST_HOME is not set: the name check is skipped. Only the pattern checks run.");
  if (history) console.log("History: every file version is checked. Commit messages, author names and author emails are not checked.");
  const hits = scanRepo(process.cwd(), home, { history, bundle });
  for (const h of hits) console.log(formatHit(h));
  for (const [reason, count] of countByRule(hits)) console.log(`  ${count} x ${reason}`);
  console.log(hits.length === 0 ? "No personal data found." : `${hits.length} hit(s).`);
  process.exitCode = hits.length === 0 ? 0 : 1;
}
