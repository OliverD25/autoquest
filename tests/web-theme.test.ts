import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = new URL("../web/src/themes/", import.meta.url);

function variables(file: string): Set<string> {
  const text = readFileSync(new URL(file, dir), "utf8");
  return new Set([...text.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((m) => m[1] as string));
}

describe("themes", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".css"));

  it("has the cyberpunk and the minimal theme", () => {
    expect(files).toEqual(expect.arrayContaining(["cyberpunk.css", "minimal.css"]));
  });

  it("defines in every theme each variable that cyberpunk defines, so no theme is half done", () => {
    const reference = variables("cyberpunk.css");
    expect(reference.size).toBeGreaterThan(20);
    for (const file of files) {
      const own = variables(file);
      const missing = [...reference].filter((name) => !own.has(name));
      expect({ file, missing }).toEqual({ file, missing: [] });
    }
  });

  it("selects each theme by its own id", () => {
    for (const file of files) expect(readFileSync(new URL(file, dir), "utf8")).toContain(`[data-theme="${file.replace(".css", "")}"]`);
  });

  it("keeps the example theme of the guide complete, so it cannot rot", () => {
    const example = new URL("../examples/theme-example/forest.css", import.meta.url);
    const own = new Set([...readFileSync(example, "utf8").matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((m) => m[1] as string));
    const missing = [...variables("cyberpunk.css")].filter((name) => !own.has(name));
    expect(missing).toEqual([]);
    expect(readFileSync(example, "utf8")).toContain(`[data-theme="forest"]`);
    expect(files).not.toContain("forest.css");
  });
});

