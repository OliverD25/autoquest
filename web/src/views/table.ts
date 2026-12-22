import { h, type Child } from "../dom.js";

export type Column<Row> = { label: string; cell: (row: Row) => Child; num?: boolean; wide?: boolean };

export type TableOptions<Row> = { empty?: string; note?: string; rowAttrs?: (row: Row) => Record<string, string> };

const columnClass = <Row>(c: Column<Row>) => [c.num ? "dash-num" : "", c.wide ? "dash-wide" : ""].join(" ").trim() || null;

/** A titled table. It scrolls sideways inside its own wrapper, so a narrow screen never scrolls the page. */
export function dataTable<Row>(title: string, columns: Column<Row>[], rows: readonly Row[], options: TableOptions<Row> = {}): HTMLElement {
  return h(
    "section",
    { class: "panel dash-panel" },
    h("div", { class: "row dash-title" }, h("h2", { class: "section-title" }, title), options.note ? h("span", { class: "muted" }, options.note) : null),
    rows.length === 0
      ? h("div", { class: "muted dash-empty" }, options.empty ?? "Nothing here")
      : h(
          "div",
          { class: "dash-scroll", role: "region", "aria-label": title, tabindex: 0 },
          h(
            "table",
            { class: "dash-table" },
            h("thead", {}, h("tr", {}, columns.map((c) => h("th", { scope: "col", class: columnClass(c) }, c.label)))),
            h("tbody", {}, rows.map((row) => h("tr", options.rowAttrs?.(row) ?? {}, columns.map((c) => h("td", { class: columnClass(c) }, c.cell(row)))))),
          ),
        ),
  );
}
