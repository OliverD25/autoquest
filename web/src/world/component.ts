import type { Change } from "../changes.js";
import { showToast } from "../components/toast.js";
import { projectCard } from "../components/project-card.js";
import { clear, h } from "../dom.js";
import { groupName } from "../format.js";
import type { GameState } from "../types.js";
import { focusHash } from "../router.js";
import { nextExtraLine } from "./extras-levels.js";
import { isDemo } from "./extras-mode.js";
import { projectToolLines } from "../tools/model.js";
import { crumbs, focusUp, LIFE, sameFocus, type Focus } from "./focus.js";
import { Minimap } from "./minimap.js";
import { buildModel } from "./model.js";
import { WorldScene } from "./scene.js";

export type WorldHandle = {
  element: HTMLElement;
  update: (state: GameState) => void;
  /** Zoom to a level as the address or a Main pane asks. It does not change the address. */
  setFocus: (focus: Focus) => void;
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
  const minimap = new Minimap((to) => scene.map.jumpTo(to));
  const hint = h("p", { class: "world-hint" }, "Drag to move · right drag to rotate · wheel to zoom · Home for the full view");
  const element = h("div", { class: "world-root" }, stage, crumbBar, side, minimap.element, hint);

  let state: GameState | null = null;
  let focus: Focus = LIFE;
  let active = false;
  let visible = true;

  /** On the World screen the address follows every zoom, so Back goes one level up. */
  const go = (next: Focus, fromAddress = false) => {
    if (sameFocus(next, focus)) return;
    focus = next;
    renderChrome();
    scene.focusOn(focus);
    if (!fromAddress && location.hash.startsWith("#/world")) {
      const hash = focusHash(next);
      if (location.hash !== hash) location.hash = hash;
    }
  };

  const scene = new WorldScene(stage, {
    onPickGroup: (groupId) => go({ level: "group", groupId }),
    onPickProject: (projectId) => {
      const groupId = state?.projects.find((p) => p.id === projectId)?.group;
      if (groupId) go({ level: "project", groupId, projectId });
    },
    onExtras: (changes) => showToast(changes),
  }, minimap);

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
    if (project) side.appendChild(projectCard(project, group, false, nextExtraLine(project.level, isDemo()), projectToolLines(state, project.id)));
    scene.setBottomInset(project && matchMedia("(max-width: 600px)").matches ? side.offsetHeight : 0);
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      if (active && focus.level !== "life") go(focusUp(focus));
      return;
    }
    if (!mapKeys(event)) return;
    if (event.key === "Home") {
      event.preventDefault();
      scene.focusOn(focus);
    } else if (scene.map.keyDown(event.code)) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event: KeyboardEvent) => scene.map.keyUp(event.code);

  /** Map keys work only on the World screen itself, with no field in focus and no shortcut modifier held. */
  function mapKeys(event: KeyboardEvent): boolean {
    if (!active || !location.hash.startsWith("#/world") || event.ctrlKey || event.metaKey || event.altKey) return false;
    const target = event.target as HTMLElement | null;
    return !(target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? ""));
  }

  const sync = () => scene.setRunning(active && visible && !document.hidden);
  const observer = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    sync();
  });
  observer.observe(element);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);

  return {
    element,
    update: (next) => {
      state = next;
      scene.setModel(buildModel(state));
      const current = focus;
      if (current.level !== "life" && !state.groups.some((g) => g.id === current.groupId)) focus = LIFE;
      renderChrome();
    },
    setFocus: (next) => go(next, true),
    play: (changes) => {
      for (const change of changes) if (change.kind === "xp") scene.popXp(change.projectId, change.amount);
    },
    setActive: (on) => {
      active = on;
      if (!on) scene.map.clearKeys();
      sync();
    },
    dispose: () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      scene.dispose();
    },
  };
}
