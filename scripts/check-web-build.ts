/**
 * Runs after the web build: the dev-only contact sheets of the later character levels and the habit items must not be in the production
 * bundle. The spoil view itself is switched off there by `import.meta.env.DEV` (web/src/dev.ts), which the unit tests
 * cover through figureChoice's `dev` argument.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = join("dist", "web", "assets");
const MARKERS = ["data-sheet-ready", "sheet-levels", "sheet-item-", "sheet-scene"];

if (!existsSync(dir)) {
  console.error(`No ${dir}: run the web build first.`);
  process.exit(1);
}
const hits = readdirSync(dir)
  .filter((f) => f.endsWith(".js"))
  .flatMap((f) => MARKERS.filter((m) => readFileSync(join(dir, f), "utf8").includes(m)).map((m) => `${f}: ${m}`));
if (hits.length > 0) {
  console.error(`The production build holds the dev-only character sheets:\n${hits.join("\n")}`);
  process.exit(1);
}
console.log("Web build check: no dev-only character sheets in the bundle.");
