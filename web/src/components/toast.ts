import { h } from "../dom.js";
import { toastLines, type Change } from "../changes.js";

export const TOAST_SECONDS = 6;

let host: HTMLElement | null = null;
let timer = 0;

/** A corner note that lists what just changed. It sits outside the screen root, so a redraw does not remove it. */
export function showToast(changes: Change[]): void {
  const lines = toastLines(changes);
  if (lines.length === 0) return;
  host ??= document.body.appendChild(h("aside", { class: "toast", role: "status", "aria-live": "polite" }));
  host.replaceChildren(...lines.map((line) => h("div", { class: "toast-line" }, line)));
  host.classList.remove("show");
  void host.offsetWidth;
  host.classList.add("show");
  window.clearTimeout(timer);
  timer = window.setTimeout(() => host?.classList.remove("show"), TOAST_SECONDS * 1000);
}
