import { h } from "../dom.js";
import type { GameState } from "../types.js";

export function filterChips(state: GameState, active: string | null, onPick: (id: string | null) => void): HTMLElement {
  const chip = (id: string | null, label: string) =>
    h("button", { type: "button", class: `chip${id === active ? " active" : ""}`, "aria-pressed": id === active, onclick: () => onPick(id) }, label);
  return h("div", { class: "wrap", role: "group", "aria-label": "Group filter" }, [
    chip(null, `All ${state.projects.length}`),
    ...state.groups.map((g) => chip(g.id, `${g.name} ${state.projects.filter((p) => p.group === g.id).length}`)),
  ]);
}
