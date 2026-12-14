import type { Change } from "../changes.js";
import { projectCard } from "../components/project-card.js";
import { clear, h } from "../dom.js";
import { groupName } from "../format.js";
import type { GameState } from "../types.js";
import { crumbs, focusUp, LIFE, sameFocus, type Focus } from "./focus.js";
import { buildModel } from "./model.js";
import { WorldScene } from "./scene.js";

export type WorldHandle = {
  element: HTMLElement;
  update: (state: GameState) => void;
  /** Show what changed with the last update. A level up animates by itself when the thing is rebuilt. */
  play: (changes: Change[]) => void;
  /** Tell the world whether its screen is the one showing. It draws only while it is on screen. */
  setActive: (active: boolean) => void;
  dispose: () => void;
};

export function createWorld(): WorldHandle {
  const stage = h("div", { class: "world-stage" });
  const crumbBar = h("nav", { class: "world-crumbs", "aria-label": "World position" });
  const side = h("aside", { class: "world-side" });
  const element = h("div", { class: "world-root" }, stage, crumbBar, side);

  let state: GameState | null = null;
  let focus: Focus = LIFE;
  let active = false;
  let visible = true;

  const go = (next: Focus) => {
    if (sameFocus(next, focus)) return;
    focus = next;
    renderChrome();
    scene.focusOn(focus);
  };

  const scene = new WorldScene(stage, {
    onPickGroup: (groupId) => go({ level: "group", groupId }),
    onPickProject: (projectId) => {
      const groupId = state?.projects.find((p) => p.id === projectId)?.group;
      if (groupId) go({ level: "project", groupId, projectId });
    },
  });

  function renderChrome(): void {
    clear(crumbBar);
    clear(side);
    side.hidden = focus.level !== "project";
    if (!state) return;
    const group = focus.level === "life" ? "" : groupName(state, focus.groupId);
    const projectId = focus.level === "project" ? focus.projectId : null;
    const project = state.projects.find((p) => p.id === projectId);
    const parts = crumbs(focus, group, project?.name ?? "");
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      if (i > 0) crumbBar.appendChild(h("span", { class: "sep" }, "/"));
      crumbBar.appendChild(h("button", { type: "button", "aria-current": last ? "true" : null, onclick: () => go(part.focus) }, part.label));
    });
    if (project) side.appendChild(projectCard(project, group));
    scene.setBottomInset(project && matchMedia("(max-width: 600px)").matches ? side.offsetHeight : 0);
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !active || focus.level === "life") return;
    go(focusUp(focus));
  };

  const sync = () => scene.setRunning(active && visible && !document.hidden);
  const observer = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    sync();
  });
  observer.observe(element);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("keydown", onKey);

  return {
    element,
    update: (next) => {
      state = next;
      scene.setModel(buildModel(next));
      const current = focus;
      if (current.level !== "life" && !next.groups.some((g) => g.id === current.groupId)) focus = LIFE;
      renderChrome();
    },
    play: (changes) => {
      for (const change of changes) if (change.kind === "xp") scene.popXp(change.projectId, change.amount);
    },
    setActive: (on) => {
      active = on;
      sync();
    },
    dispose: () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("keydown", onKey);
      scene.dispose();
    },
  };
}
