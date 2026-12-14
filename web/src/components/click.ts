import { h, type Child } from "../dom.js";

/**
 * The link that makes a whole pane clickable. Its ::after covers the pane (see .stretch in base.css), so the pane is one
 * real address (middle click and "open in new tab" work) and no link sits inside another one.
 */
export function stretchLink(href: string, ...children: Child[]): HTMLAnchorElement {
  return h("a", { class: "stretch", href }, ...children);
}

/** A pane that is a button, not an address: Enter and Space press it as well as a click. */
export function pressable(node: HTMLElement, onPress: () => void, pressed: boolean | null = null): HTMLElement {
  node.classList.add("clickable");
  node.setAttribute("role", "button");
  node.tabIndex = 0;
  if (pressed !== null) node.setAttribute("aria-pressed", String(pressed));
  node.addEventListener("click", onPress);
  node.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onPress();
  });
  return node;
}
