import { APPROVED_MAX, DESIGNED_LINES, DEFAULT_LINE, DESIGNED_MAX, EXTRA_LEVELS, extraRecordId, figureRecordId, itemRecordId, MAX_TIER, TOOL_MAX_LEVEL, toolRecordId } from "../src/core/looks.js";
import { FIGURE_IDS } from "../src/core/character.js";
import { WORLD_IDS } from "../src/core/world.js";
import { clearLooks, installLooks } from "../web/src/looks/store.js";

/**
 * A made-up pack for the tests: every record a real pack has, with plain test looks. The real looks live in the private
 * looks repo and are never read by a test.
 */
export function madeUpRecords(): Record<string, unknown> {
  const records: Record<string, unknown> = {};
  for (const figure of FIGURE_IDS) {
    for (let n = APPROVED_MAX + 1; n <= DESIGNED_MAX; n++) {
      records[figureRecordId(figure, n)] = {
        name: `Test step ${n}`,
        add: [{ x: 0.1 * n, y: 0, z: 6, w: 0.2, d: 0.2, h: 0.2, c: "#123456", t: `test-${n}` }],
        ...(n % 5 === 0 ? { paint: { torso: "#654321" } } : {}),
        ...(n === 10 ? { drop: ["test-9"] } : {}),
      };
    }
  }
  for (const line of [...DESIGNED_LINES, DEFAULT_LINE]) {
    for (let t = 1; t <= MAX_TIER; t++) {
      const boxes = Array.from({ length: t + 1 }, (_, i) => ({ x: 0.1 * i, y: 0.1, z: 0.1, w: 0.1, d: 0.1, h: 0.1 * t, c: "#abcdef", t: "item", ...(i === t ? { g: true } : {}) }));
      records[itemRecordId(line, t)] = { name: `Test ${line} ${t}`, boxes, frame: { centre: [0.75, 1, 0.75], distance: 9 } };
    }
  }
  for (let level = 2; level <= TOOL_MAX_LEVEL; level++) {
    records[toolRecordId(level)] = { boxes: [{ x: 0, y: 0, z: 0, w: 0.5, d: 0.5, h: 0.2 * level, c: "tool" }, { x: 0.1, y: 0.1, z: 0.2 * level, w: 0.2, d: 0.2, h: 0.1, c: "tool-light", g: true }] };
  }
  for (const kind of WORLD_IDS) {
    for (const level of EXTRA_LEVELS) {
      records[extraRecordId(kind, level)] = {
        parts: [
          { shape: "box", size: [0.2, 0.2, 0.2], pos: [0, "top", 0], tone: "amber" },
          { shape: "ball", size: [0.1, 0.1, 0.1], pos: [["*", "half", 0.5], ["+", "top", 0.3], 0], tone: "pink", glow: true, motion: { kind: "spin", speed: 1 } },
          { shape: "ball", size: [0.1, 0.1, 0.1], pos: [0, 0, 0], tone: "white", when: ["<", 60, "level"] },
        ],
        ...(level === 10 ? { plain: true } : {}),
      };
    }
  }
  return records;
}

export function installMadeUpLooks(): void {
  clearLooks();
  installLooks(madeUpRecords());
}
