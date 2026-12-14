import { h } from "../dom.js";
import { availableThemes, chooseTheme, pickTheme, themeLabel } from "../theme.js";

export function themeSwitch(): HTMLElement {
  const current = pickTheme();
  const select = h(
    "select",
    { class: "theme-select", "aria-label": "Theme", onchange: (event) => chooseTheme((event.target as HTMLSelectElement).value) },
    availableThemes().map((id) => h("option", { value: id, selected: id === current }, themeLabel(id))),
  );
  return h("label", { class: "theme-switch" }, h("span", { class: "muted" }, "Theme"), select);
}
