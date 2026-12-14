import "./styles/base.css";
import { startDemoFeed, startLiveFeed, type FeedStatus } from "./api.js";
import { diffStates } from "./changes.js";
import { showToast } from "./components/toast.js";
import { header } from "./components/header.js";
import { clear, h } from "./dom.js";
import { applyTheme } from "./theme.js";
import { currentRoute, onRouteChange } from "./router.js";
import type { GameState } from "./types.js";
import type { ViewContext } from "./views/context.js";
import { mainView } from "./views/main.js";
import { sessionView } from "./views/session.js";
import { pauseWorld, playWorld, worldFull, worldPanel } from "./world-slot.js";

applyTheme();

const root = document.getElementById("app");
if (!root) throw new Error("the page has no #app element");

let state: GameState | null = null;
let status: FeedStatus = "connecting";
let filter: string | null = null;

function emptyHint(): HTMLElement {
  if (status === "missing") {
    return h("section", { class: "panel" }, h("h2", {}, "No game data yet"), h("div", {}, "Run ", h("code", {}, "autoquest sync run"), " in a terminal. This screen fills in by itself."));
  }
  return h("section", { class: "panel" }, h("div", { class: "muted" }, status === "reconnecting" ? "Waiting for the server..." : "Loading..."));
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
  else if (route === "world") body = worldFull(ctx.state);
  else body = mainView(ctx, worldPanel(ctx.state));
  if (!ctx || route === "session") pauseWorld();
  clear(root);
  root.appendChild(h("div", { class: "shell" }, header(route, status), body));
}

const handlers = {
  onState: (next: GameState) => {
    const changes = diffStates(state, next);
    state = next;
    if (filter !== null && !next.groups.some((g) => g.id === filter)) filter = null;
    render();
    if (changes.length > 0) {
      showToast(changes);
      playWorld(changes);
    }
  },
  onStatus: (next: FeedStatus) => {
    status = next;
    render();
  },
};

onRouteChange(render);
const query = new URLSearchParams(location.search);
if (query.get("demo") === "1") startDemoFeed(handlers, query.get("play") === "1");
else startLiveFeed(handlers);
render();
