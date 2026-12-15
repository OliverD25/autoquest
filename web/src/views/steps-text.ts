import { h, type Child } from "../dom.js";

/**
 * The steps of a bounty come from a file in another project, so they are never trusted as HTML. The text is read as a small
 * part of Markdown (paragraphs, numbered and bullet lists, inline code, bold; a link shows as its text and address) and every
 * piece becomes a text node. Anything else, tags included, stays plain text.
 */

export type Inline = { kind: "text" | "code" | "bold"; text: string };
export type Block = { kind: "p"; parts: Inline[] } | { kind: "ol" | "ul"; items: Inline[][] };

const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const TOKEN = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  const push = (kind: Inline["kind"], value: string) => {
    if (!value) return;
    const prev = out[out.length - 1];
    if (kind === "text" && prev?.kind === "text") prev.text += value;
    else out.push({ kind, text: value });
  };
  for (const m of text.matchAll(TOKEN)) {
    push("text", text.slice(last, m.index));
    if (m[1] !== undefined) push("code", m[1]);
    else if (m[2] !== undefined) push("bold", m[2]);
    else push("text", `${m[3]} (${m[4]})`);
    last = (m.index ?? 0) + m[0].length;
  }
  push("text", text.slice(last));
  return out;
}

export function parseSteps(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const endPara = () => {
    if (para.length > 0) blocks.push({ kind: "p", parts: parseInline(para.join(" ")) });
    para = [];
  };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const numbered = NUMBERED.exec(line);
    const bullet = numbered ? null : BULLET.exec(line);
    const item = numbered ?? bullet;
    if (item) {
      endPara();
      const kind = numbered ? "ol" : "ul";
      const prev = blocks[blocks.length - 1];
      if (prev && prev.kind === kind) prev.items.push(parseInline(item[1] ?? ""));
      else blocks.push({ kind, items: [parseInline(item[1] ?? "")] });
    } else if (line.trim() === "") {
      endPara();
    } else {
      // A line under a list item that is not a new item continues that item.
      const prev = blocks[blocks.length - 1];
      if (para.length === 0 && prev && prev.kind !== "p" && /^\s+/.test(line)) {
        prev.items[prev.items.length - 1]?.push(...parseInline(` ${line.trim()}`));
      } else para.push(line.trim());
    }
  }
  endPara();
  return blocks;
}

function inlineNodes(parts: Inline[]): Child[] {
  return parts.map((p) => (p.kind === "code" ? h("code", {}, p.text) : p.kind === "bold" ? h("strong", {}, p.text) : p.text));
}

export function stepsBlock(text: string): HTMLElement {
  const blocks = parseSteps(text);
  return h(
    "div",
    { class: "steps-text" },
    blocks.map((b) => (b.kind === "p" ? h("p", {}, inlineNodes(b.parts)) : h(b.kind, {}, b.items.map((item) => h("li", {}, inlineNodes(item)))))),
  );
}
