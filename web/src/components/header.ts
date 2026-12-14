import type { FeedStatus } from "../api.js";
import { h } from "../dom.js";
import { logo } from "./logo.js";
import { themeSwitch } from "./theme-switch.js";
import { ROUTES, type Route } from "../router.js";

const STATUS_LABEL: Record<FeedStatus, string> = {
  connecting: "connecting",
  live: "live",
  reconnecting: "reconnecting",
  missing: "no data",
  demo: "demo data",
};

export function header(route: Route, status: FeedStatus): HTMLElement {
  return h(
    "header",
    { class: "topbar" },
    h("h1", { class: "brand" }, logo(), h("span", {}, "autoquest://hud")),
    h("nav", { class: "nav" }, ROUTES.map((r) => h("a", { href: r.hash, class: r.route === route ? "active" : "", "aria-current": r.route === route ? "page" : null }, r.label))),
    themeSwitch(),
    h("div", { class: `status ${status}`, role: "status" }, h("span", { class: "dot" }), h("span", {}, STATUS_LABEL[status])),
  );
}
