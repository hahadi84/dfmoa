import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as policy from "../src/lib/observation-policy.mjs";
import { preparePriceSnapshot, hasPublicPriceEvidence } from "../src/lib/product-offer-validation.mjs";
import { selectPilotPrices } from "../src/lib/pilot-prices.mjs";
import { soldOutChecks } from "../src/lib/store-checks.mjs";
import { readShinsegaeDetail } from "./retailer-snapshot.mjs";
import { shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";

const source = readFileSync("src/lib/compare-board.ts", "utf8");
const exports = {};
runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports, require: id => { assert.equal(id, "./observation-policy.mjs"); return policy; } });
const { quoteRows, filterPriceList, gapBetween, homePriceItems } = exports;
const now = Date.parse("2026-12-15T10:00:00+09:00");
const hour = 3600000;
const item = (id, prices, count = 0, volume = "50ml") => ({
  id, slug: id, category: "perfume", volume, count,
  quotes: prices.map(([storeId, krwPrice, hours]) => ({
    storeId, krwPrice, observedAt: new Date(now - hours * hour).toISOString()
  })),
});

test("home keeps searched products first and fills six places with the latest other valid prices", () => {
  const rows = quoteRows([
    item("a", [["shilla", 300, 3]], 2), item("b", [["shilla", 200, 2]], 1),
    item("c", [["shilla", 700, 8]], 5), item("no-price", [], 100),
    item("old", [["shilla", 100, 73]], 25), item("free", [["shilla", 0, 1]], 20),
    ...[1, 3, 8, 7].map(n => item("p" + n, [["shilla", 100 - n, n]])),
  ], now);
  const { items, ranked, mixed } = homePriceItems(rows, new Date(now).toISOString(), now);
  assert.equal(ranked, true);
  assert.equal(mixed, true);
  assert.deepEqual(Array.from(items, r => r.id), ["c", "a", "b", "p1", "p3", "p7"]);
  assert.equal(rows.length, 7);
});

test("home drops expired search ranking and never fills gaps with missing or expired prices", () => {
  const rows = quoteRows([item("a", [["shilla", 10, 72]], 100), item("b", [["shilla", 20, 1]], 1)], now);
  for (const date of [null, new Date(now - 48 * hour).toISOString(), new Date(now + hour).toISOString()]) {
    const result = homePriceItems(rows, date, now);
    assert.equal(result.ranked, false);
    assert.equal(result.mixed, false);
    assert.deepEqual(Array.from(result.items, r => r.id), ["b", "a"]);
  }
  const demand = new Date(now).toISOString();
  const smaller = homePriceItems(quoteRows(rows, now + 1), demand, now + 1);
  assert.equal(smaller.ranked, true);
  assert.equal(smaller.mixed, false);
  assert.equal(smaller.items.length, 1);
  assert.equal(homePriceItems([], demand, now).items.length, 0);
});

test("only current per-store observations can create a price difference", () => {
  const [row] = quoteRows([item("a", [["lotte", 100, 48], ["lotte", 80, 49], ["shilla", 170, 72]])], now);
  assert.equal(row.difference, 70);
  assert.equal(row.price, 100);
  const [single] = quoteRows([row], now + 1);
  assert.equal(single.difference, null);
  assert.equal(quoteRows([row], now + 24 * hour + 1).length, 0);
  assert.equal(quoteRows([item("empty", [["lotte", 0, 2], ["shilla", 3, -2]])], now).length, 0);
  const [distant] = quoteRows([item("b", [["lotte", 220, 2], ["shilla", 1, 27]])], now);
  assert.equal(distant.price, 220);
  assert.equal(distant.difference, null);
});

test("equal prices, inclusive budgets, ties and multiple stores remain distinct", () => {
  const rows = quoteRows([
    item("equal", [["lotte", 50000, 2], ["shilla", 50000, 1]], 1),
    item("low", [["lotte", 45000, 2]], 1),
    item("high", [["lotte", 200000, 2], ["shilla", 211000, 5]], 3),
  ], now);
  const list = (budget, multi, sort) => Array.from(filterPriceList(rows, "", budget, multi, sort).matches, row => row.id);
  assert.deepEqual(list(50000, true, "price"), ["equal"]);
  assert.deepEqual(list(200000, false, "popular"), ["high", "low", "equal"]);
  assert.deepEqual(list(0, false, "gap"), ["high", "equal", "low"]);
  assert.equal(rows[0].difference, 0);
  assert.equal(filterPriceList(rows, "beauty", 0, false, "price").matches.length, 0);
});

test("an empty multi-store list offers only recent products in the same category and budget", () => {
  const rows = quoteRows([
    item("repeat", [["shilla", 50000, 1], ["shilla", 45000, 2]], 5),
    item("distant", [["shilla", 42000, 1], ["lotte", 39000, 26]]),
    item("expired", [["shilla", 40000, 73]]),
    item("above", [["shilla", 50001, 2]]),
    { ...item("other", [["lotte", 40000, 1]]), category: "beauty" },
    item("tie", [["lotte", 60000, 1], ["shilla", 60000, 2]]),
  ], now);
  const list = (budget, multi) => filterPriceList(rows, "perfume", budget, multi, "price");
  const empty = list(50000, true);
  assert.equal(empty.matches.length, 0);
  assert.equal(empty.singleStoreCount, 2);
  const relaxed = list(50000, false);
  assert.deepEqual(Array.from(relaxed.matches, row => row.id), ["distant", "repeat"]);
  assert.equal(relaxed.singleStoreCount, 0);
  assert.equal(list(40000, true).singleStoreCount, 0);
  assert.equal(list(60000, true).singleStoreCount, 0);
  assert.equal(list(60000, true).matches[0].id, "tie");
  assert.equal(filterPriceList([], "", 0, true, "gap").singleStoreCount, 0);
});

test("unit prices round to the won and unmatched times or missing sizes produce no comparison", () => {
  const [small, large, old] = quoteRows([
    item("p117", [["shilla", 167769, 1]]), item("p118", [["shilla", 234344, 2]], 0, "100ml"),
    item("c", [["shilla", 181500, 26]], 0, "세트"),
  ], now);
  assert.equal(small.tenMl, 33554);
  assert.equal(large.tenMl, 23434);
  assert.equal(old.tenMl, null);
  assert.equal(gapBetween(small, large), 66575);
  assert.equal(small.price - gapBetween(small, large), 101194);
  assert.equal(gapBetween(small, old), null);
  assert.equal(gapBetween(small), null);
});

function observe(id, volume, sources = {}) {
  return preparePriceSnapshot({id, volume, brand: "catalog"}, { productId: id, sources }, now).sources;
}

test("stock notices supersede an older public price, and cannot renew the price at a later build", () => {
  const previous = { id: "shilla-162513000012", title: "AVENTUS 50ml", brand: "CREED", priceBasis: "guest",
    priceUsd: 300, priceKrw: 395880, manufacturerRef: "1105042", fetchedAt: "2026-12-14T18:55:13+09:00" };
  const stock = date => observe("p1", "50ml", { shilla: { status:"ok", items:[{...previous, fetchedAt:date}] } });
  assert.equal(stock(previous.fetchedAt).shilla.items.length, 0);
  assert.equal(soldOutChecks("p1", now).length, 3);
  assert.equal(soldOutChecks("p1", now + 72 * hour).length, 0);
  assert.equal(stock("2026-12-15T09:55:00+09:00").shilla.items.length, 1);
});

test("reviewed whisky search rows require the recorded retailer, price, title, source and timestamp", () => {
  const rows = observe("p25", "700ml");
  const pilotOffers = ["lotte", "shinsegae"].map(storeId => {
    const [item] = rows[storeId].items;
    assert.ok(hasPublicPriceEvidence("p25", storeId, item));
    for (const patch of [{ priceKrw: 1 }, { title: "발렌타인 21년 말본 에디션 700ml" },
      { fetchedAt: new Date(now).toISOString() }, { priceEvidenceUrl: "https://example.org" }]) {
      assert.ok(!hasPublicPriceEvidence("p25", storeId, { ...item, ...patch }));
    }
    return { ...item, storeId, krwPrice: item.priceKrw, usdPrice: item.priceUsd, observedAt: item.fetchedAt };
  });
  assert.equal(rows.shilla.items.length, 0);
  assert.equal(selectPilotPrices("p25", pilotOffers, now).length, 2);
  assert.equal(selectPilotPrices("p25", pilotOffers, now + 72 * hour).length, 0);
});

test("Chanel and Margiela have same-day prices on exactly two verified listings", () => {
  for (const [id, value, ref] of [["p12",203719,"107360"], ["p15",179752,"L5072402"]]) {
    const quotes = Object.values(observe(id, "100ml")).flatMap(source => source.items);
    assert.equal(quotes.length, 2);
    assert.ok(quotes.every(row => row.priceKrw === value && row.manufacturerRef === ref));
  }
});

test("a restock alert disqualifies a paid listing even if the price is still on screen", () => {
  const product = { id: "p15", volume: "100ml", brand: "Maison Margiela" };
  const listing = shinsegaeDetail(product.id);
  const html = '<div class="prInfo"><h2 class="name"><em><a>메종 마르지엘라 향수</a></em><span>레이지 선데이 모닝 EDT 100ml</span></h2>' +
    '<div class="priceInfoFlat"><div class="inWrap"><span class="tit">판매가</span><div class="info"><span class="dollarNum">$135</span><span class="saleNum">179,752원</span></div></div></div></div>' +
    '<div id="dtlInfo"><div class="infoCode"><div class="code"><span>Ref.NO<em>' + listing.ref + '</em></span><span>상품 코드<em>' + listing.code + '</em></span></div></div></div>';
  assert.equal(readShinsegaeDetail(html, product, new Date(now).toISOString()).length, 1);
  for (const text of ["재입고 알림", "일시품절", "판매 종료"]) {
    assert.equal(readShinsegaeDetail(html.replace("</h2>", "</h2>" + text), product, new Date(now).toISOString()).length, 0);
  }
});
