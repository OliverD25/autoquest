import "./styles/base.css";
import "./styles/character.css";
import "./styles/bounties.css";
import "./styles/dashboard.css";
import { startDemoFeed, startLiveFeed, type FeedStatus } from "./api.js";
import { diffStates } from "./changes.js";
import { showToast } from "./components/toast.js";
import { header } from "./components/header.js";
import { clear, h } from "./dom.js";
import { applyTheme, themeLayout } from "./theme.js";
import { currentRoute, onRouteChange, parseWorldTarget, resolveFocus } from "./router.js";
import type { GameState } from "./types.js";
import type { ViewContext } from "./views/context.js";
import { characterView } from "./views/character.js";
import { mainView } from "./views/main.js";
import { disposeCharacter } from "./character/slot.js";
import { stopReveal } from "./character/reveal-play.js";
import { refreshLooks } from "./looks/load.js";
import { sessionView } from "./views/session.js";
import { bountiesView } from "./views/bounties.js";
import { pauseWorld, playWorld, setWorldFocus, worldFull, worldPanel } from "./world-slot.js";
import { LIFE } from "./world/focus.js";

const tableMain = themeLayout(applyTheme()) === "table";

const root = document.getElementById("app");
if (!root) throw new Error("the page has no #app element");

let state: GameState | null = null;
let status: FeedStatus = "connecting";
let filter: string | null = null;
let zoomKey = "";

function emptyHint(): HTMLElement {
  if (status === "missing") {
    return h("section", { class: "panel" }, h("h2", {}, "No game data yet"), h("div", {}, "Run ", h("code", {}, "autoquest sync run"), " in a terminal. This screen fills in by itself."));
  }
  return h("section", { class: "panel" }, h("div", { class: "muted" }, status === "reconnecting" ? "Waiting for the server..." : "Loading..."));
}

/**
 * The address sets the zoom on the World screen and the group filter sets it on Main. It is set once per change of those,
 * not on every update, so a zoom the person made with the mouse stays.
 */
function zoomWorld(current: GameState, route: "main" | "world"): void {
  const key = route === "world" ? `world|${location.hash}` : `main|${filter ?? ""}`;
  if (key === zoomKey) return;
  zoomKey = key;
  if (route === "world") {
    setWorldFocus(resolveFocus(parseWorldTarget(location.hash), current.groups, current.projects));
  } else {
    setWorldFocus(filter !== null && current.groups.some((g) => g.id === filter) ? { level: "group", groupId: filter } : LIFE);
  }
}

function render(): void {
  if (!root) return;
  const route = currentRoute();
  const ctx: ViewContext | null = state && {
    state,
    filter,
    setFilter: (id) => {
      filter = id;
      render();
    },
  };
  let body: HTMLElement;
  if (!ctx) body = emptyHint();
  else if (route === "session") body = sessionView(ctx);
  else if (route === "bounties") body = bountiesView(ctx.state);
  else if (route === "character") body = characterView(ctx.state);
  else if (route === "world") body = worldFull(ctx.state);
  else body = mainView(ctx, tableMain ? null : worldPanel(ctx.state));
  if (route !== "character" || !ctx) {
    stopReveal();
    disposeCharacter();
  }
  if (!ctx || route === "session" || route === "character" || route === "bounties" || (route === "main" && tableMain)) pauseWorld();
  else zoomWorld(ctx.state, route);
  clear(root);
  root.appendChild(h("div", { class: "shell" }, header(route, status, state?.bounties?.totals.open ?? 0), body));
}

function applyState(next: GameState): void {
  const changes = diffStates(state, next);
  state = next;
  if (filter !== null && !next.groups.some((g) => g.id === filter)) filter = null;
  render();
  if (changes.length > 0) {
    showToast(changes);
    playWorld(changes);
  }
}

const onStatus = (next: FeedStatus) => {
  status = next;
  render();
};

const query = new URLSearchParams(location.search);
onRouteChange(render);
if (query.get("demo") === "1") {
  // The demo shows only the public looks, so it asks the server for nothing.
  startDemoFeed({ onState: applyState, onStatus }, query.get("play") === "1");
} else {
  // A state is shown only after the looks it has earned are in, so a reveal never plays a level the page cannot draw.
  let queue = Promise.resolve();
  startLiveFeed({
    onState: (next) => {
      queue = queue
        .then(() => refreshLooks(next))
        .then(() => applyState(next))
        .catch((err: unknown) => console.error(err));
    },
    onStatus,
  });
}
render();
