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

/** `openBounties` puts a small count on the Bounties link when tasks wait. */
export function header(route: Route, status: FeedStatus, openBounties = 0): HTMLElement {
  return h(
    "header",
    { class: "topbar" },
    h("h1", { class: "brand" }, logo(), h("span", {}, "autoquest://hud")),
    h(
      "nav",
      { class: "nav" },
      ROUTES.map((r) => {
        const count = r.route === "bounties" && openBounties > 0 ? openBounties : 0;
        return h(
          "a",
          { href: r.hash, class: r.route === route ? "active" : "", "aria-current": r.route === route ? "page" : null, "aria-label": count ? `${r.label}, ${count} open` : null },
          r.label,
          count ? h("span", { class: "nav-count" }, String(count)) : null,
        );
      }),
    ),
    themeSwitch(),
    h("div", { class: `status ${status}`, role: "status" }, h("span", { class: "dot" }), h("span", {}, STATUS_LABEL[status])),
  );
}
