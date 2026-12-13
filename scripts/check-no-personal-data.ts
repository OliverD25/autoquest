import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type Hit = { file: string; line: number; reason: string };

const SKIPPED_FILES = new Set(["pnpm-lock.yaml"]);
const ALLOWED_EMAILS = new Set(["noreply@anthropic.com"]);
// Reserved example domains are made-up by definition.
const EXAMPLE_DOMAIN = /@(?:[a-z0-9-]+\.)*example\.(?:com|org|net|test)$/i;

const PATTERNS: Array<{ reason: string; re: RegExp }> = [
  { reason: "a Windows user folder path", re: /[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s<>"'`*{}]+[\\/]/ },
  { reason: "a macOS user folder path", re: /(?:^|[^A-Za-z0-9_.-])\/Users\/[^/\s<>"'`*{}]+\// },
  { reason: "a Linux home folder path", re: /(?:^|[^A-Za-z0-9_.-])\/home\/[^/\s<>"'`*{}]+\// },
  { reason: "AUTOQUEST_HOME set to an absolute path", re: /AUTOQUEST_HOME=["']?(?:\/|[A-Za-z]:[\\/])/ },
];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

type Term = { reason: string; test: (line: string) => boolean };

const slashes = (text: string) => text.toLowerCase().replaceAll("\\", "/");
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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

export function scanRepo(repoDir: string, home: string): Hit[] {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: repoDir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0")
    .filter((f) => f !== "" && !SKIPPED_FILES.has(f));
  const repoName = repoDir.split(/[\\/]/).filter(Boolean).pop() ?? "";
  const terms = loadPrivateTerms(home, repoName);
  const hits: Hit[] = [];
  for (const file of files) {
    const path = join(repoDir, file);
    if (!existsSync(path)) continue;
    const buffer = readFileSync(path);
    if (buffer.subarray(0, 8000).includes(0)) continue;
    buffer
      .toString("utf8")
      .split(/\r?\n/)
      .forEach((text, i) => {
        const line = i + 1;
        for (const p of PATTERNS) if (p.re.test(text)) hits.push({ file, line, reason: p.reason });
        for (const email of text.match(EMAIL) ?? []) {
          if (!ALLOWED_EMAILS.has(email.toLowerCase()) && !EXAMPLE_DOMAIN.test(email)) {
            hits.push({ file, line, reason: "an email address" });
          }
        }
        for (const t of terms) if (t.test(text)) hits.push({ file, line, reason: t.reason });
      });
  }
  return hits;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const home = process.env.AUTOQUEST_HOME || join(homedir(), ".autoquest");
  const hits = scanRepo(process.cwd(), home);
  for (const h of hits) console.log(`${h.file}:${h.line}: ${h.reason}`);
  console.log(hits.length === 0 ? "No personal data found." : `${hits.length} hit(s).`);
  process.exitCode = hits.length === 0 ? 0 : 1;
}
