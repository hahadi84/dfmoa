import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { createElement } from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import ts from "typescript";

function compile(file, modules = {}) {
  const exports = {};
  const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  runInNewContext(outputText, { exports, require: id => { assert.ok(id in modules, id); return modules[id]; } });
  return exports;
}

const { productHistoryRows, PriceHistoryPanel } = compile("components/price-history-panel.tsx", {
  "@/lib/site-data": compile("lib/site-data.ts"), "react/jsx-runtime": jsx,
});
const now = Date.parse("2026-12-22T10:00:00+09:00");
const subject = { type: "product", key: "sample" };
const point = (searchedAt, price = 123000) => ({
  searchedAt, bestKrwPrice: price, bestStoreId: "shilla", offers: [{ storeId: "shilla", krwPrice: price }],
});
const rowsFor = points => productHistoryRows({ subject, points }, subject.key, now);
const render = rows => load(renderToStaticMarkup(createElement(PriceHistoryPanel, { rows })));

test("history requires the same product, store, amount and a valid observation in the last 90 days", () => {
  const row = point("2026-12-19 10:00");
  assert.equal(productHistoryRows({ subject, points: [row] }, "other", now).length, 0);
  const rows = rowsFor([
    point("2026-09-23 09:59"), point("2026-09-23 10:00"), point("invalid"), point("2026-12-22 10:01"),
    { ...row, bestStoreId: "lotte" }, { ...row, bestKrwPrice: 100 }, point(row.searchedAt, 0),
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].dateTime, "2026-09-23T10:00:00+09:00");
  assert.equal(render([])("#price-history").length, 0);
});

test("a short history shows the actual older amounts without a current low badge or a chart", () => {
  const $ = render(rowsFor([point("2026-12-17 11:10"), point("2026-12-18 12:30", 99000)]));
  assert.equal($("section#price-history[data-nosnippet] tbody tr").length, 2);
  assert.equal($("time").first().text(), "2026-12-18 12:30");
  assert.equal($("tbody tr").first().find("td").eq(1).text(), "신라");
  assert.equal($("tbody tr").first().find("td").last().text(), "₩99,000");
  assert.equal($(".is-available, svg").length, 0);
});

test("the table shows only the last three observations while the chart uses the full series", () => {
  const points = Array.from({ length: 7 }, (_, i) => point("2026-12-1" + i + " 10:00"));
  const $ = render(rowsFor(points));
  assert.equal($("time").length, 3);
  assert.equal($("time").last().text(), "2026-12-14 10:00");
  const coords = $("polyline").attr("points").split(" ");
  assert.equal(coords.length, 7);
  assert.ok(coords.every(pair => pair.endsWith(",50.00")));
});
