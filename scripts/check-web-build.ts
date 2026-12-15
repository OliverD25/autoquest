/**
 * Runs at the end of `pnpm build`. The later looks are sealed in packs/looks.pack and reach the browser only from the server,
 * once earned (GET /api/looks). This check fails the build when:
 * - a folder named `secret` is back under web/src (readable looks in the public repo);
 * - the browser bundle holds look data: a record id, a figure step, an extra's number form, or the old review sheets;
 * - the pack is missing where `autoquest serve` looks for it.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const problems: string[] = [];

function folders(dir: string): string[] {
  return readdirSync(dir)
    .map((name) => join(dir, name))
    .filter((path) => statSync(path).isDirectory())
    .flatMap((path) => [path, ...folders(path)]);
}

for (const dir of folders(join("web", "src"))) {
  if (dir.split(/[\\/]/).pop()?.toLowerCase() === "secret") problems.push(`${dir}: a folder named "secret" under web/src; later looks belong in the private looks repo`);
}

const assets = join("dist", "web", "assets");
const MARKERS: Array<[string, RegExp]> = [
  ["a review sheet", /data-sheet-ready|sheet-levels|sheet-item-|sheet-scene/],
  ["a record id", /["'`](figure|item|extra):[a-z-]+:\d+["'`]|["'`]tool:\d+["'`]/],
  ["a look defined in code (a figure step, an item tier or an extra)", /\{\s*name:[^,{}]{1,80},\s*(add|drop|paint|boxes|make|plain):/],
  ["an extra part with numbers that depend on the thing", /\[\s*"[+*\-/]"\s*,\s*"(top|half|height|width|level)"/],
];
if (!existsSync(assets)) problems.push(`No ${assets}: run the web build first.`);
else {
  for (const file of readdirSync(assets).filter((f) => f.endsWith(".js"))) {
    const text = readFileSync(join(assets, file), "utf8");
    for (const [what, pattern] of MARKERS) if (pattern.test(text)) problems.push(`${file}: holds ${what}`);
  }
}

if (!existsSync(join("packs", "looks.pack"))) problems.push("No packs/looks.pack: `autoquest serve` would show only the public looks.");

if (problems.length > 0) {
  console.error(`Web build check failed:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("Web build check: no later looks in the bundle, no secret folder, the looks pack is in place.");
