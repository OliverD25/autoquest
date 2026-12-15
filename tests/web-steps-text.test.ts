import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { parseInline, parseSteps, stepsBlock } from "../web/src/views/steps-text.js";

/** The least of a DOM that dom.ts uses, so the renderer runs in node and the test can see every node it made. */
type FakeNode = { tag: string; text?: string; children: FakeNode[]; attrs: Record<string, string>; className: string };

function fakeDocument(): { created: string[] } {
  const created: string[] = [];
  const element = (tag: string): FakeNode & Record<string, unknown> => {
    created.push(tag);
    const node = {
      tag,
      children: [] as FakeNode[],
      attrs: {} as Record<string, string>,
      className: "",
      setAttribute(k: string, v: string) {
        node.attrs[k] = v;
      },
      addEventListener() {},
      appendChild(child: FakeNode) {
        node.children.push(child);
        return child;
      },
      set innerHTML(_: string) {
        throw new Error("innerHTML must not be used");
      },
    };
    return node;
  };
  (globalThis as { document?: unknown }).document = {
    createElement: element,
    createTextNode: (text: string) => ({ tag: "#text", text, children: [], attrs: {}, className: "" }),
  };
  return { created };
}

const textOf = (n: FakeNode): string => (n.tag === "#text" ? (n.text ?? "") : n.children.map(textOf).join(""));

afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
});

describe("the safe steps renderer", () => {
  it("reads numbered and bullet lists, paragraphs, inline code and bold", () => {
    const blocks = parseSteps("Before you start:\n\n1. Open the **draft page**.\n2. Type `approve`.\n\n- the price line\n- the return line\n\nThat is all.");
    expect(blocks.map((b) => b.kind)).toEqual(["p", "ol", "ul", "p"]);
    expect(blocks[1]).toEqual({
      kind: "ol",
      items: [
        [{ kind: "text", text: "Open the " }, { kind: "bold", text: "draft page" }, { kind: "text", text: "." }],
        [{ kind: "text", text: "Type " }, { kind: "code", text: "approve" }, { kind: "text", text: "." }],
      ],
    });
    expect(blocks[2]).toMatchObject({ kind: "ul", items: [[{ text: "the price line" }], [{ text: "the return line" }]] });
  });

  it("shows a link as plain text with its address", () => {
    expect(parseInline("See [the board](https://example.com/b).")).toEqual([{ kind: "text", text: "See the board (https://example.com/b)." }]);
  });

  it("keeps tags as text and builds only list, paragraph, code and bold nodes", () => {
    const { created } = fakeDocument();
    const hostile = '1. <script>alert(1)</script>\n2. <img src=x onerror="alert(2)"> and `<b>code</b>`\n\n**<i>bold</i>** <a href="javascript:x">link</a>';
    const node = stepsBlock(hostile) as unknown as FakeNode;
    expect(new Set(created)).toEqual(new Set(["div", "ol", "li", "code", "p", "strong"]));
    const text = textOf(node);
    expect(text).toContain("<script>alert(1)</script>");
    expect(text).toContain('<img src=x onerror="alert(2)">');
    expect(text).toContain("<b>code</b>");
    expect(text).toContain('<a href="javascript:x">link</a>');
  });

  it("never uses innerHTML in the bounty views", () => {
    for (const file of ["steps-text.ts", "bounty-card.ts", "bounties.ts"]) {
      expect(readFileSync(new URL(`../web/src/views/${file}`, import.meta.url), "utf8")).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/);
    }
  });
});
