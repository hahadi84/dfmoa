import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as policy from "../src/lib/observation-policy.mjs";
import * as bottles from "../src/lib/whisky-pilot.mjs";
import * as details from "../src/lib/shinsegae-product-details.mjs";
import * as pilotPrices from "../src/lib/pilot-prices.mjs";

function load(name, dependencies = {}) {
  const source = readFileSync(`src/lib/${name}.ts`, "utf8");
  const exports = {};
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: id => dependencies[id] });
  return exports;
}
const { quoteRows } = load("compare-board", { "./observation-policy.mjs": policy });
const { relatedProductOffer } = load("recent-offers", {
  "./observation-policy.mjs": policy,
  "./price-display": load("price-display", {
    "./whisky-pilot.mjs": bottles, "./shinsegae-product-details.mjs": details,
    "./pilot-prices.mjs": pilotPrices,
  }),
});
const { alternativeCandidates, pricedAlternatives, strengthChoiceQuote, searchChoiceRow, searchHeadlinePrice } = load("search-alternatives", {
  "./observation-policy.mjs": policy,
  "./product-groups": load("product-groups"),
});
const product = (id, volume = "700ml", categorySlug = "liquor") => ({ id, slug: "item-" + id, volume, categorySlug });
const source = product("p6");
const a = product("p25"), b = product("p29"), c = product("p26", "750ml");
const now = Date.parse("2026-12-26T15:00:00+09:00");
const row = (item, hours, price = 100000) => ({
  ...item, category: item.categorySlug,
  quotes: [{ storeId: "shilla", krwPrice: price, observedAt: new Date(now - hours * 3600000).toISOString() }],
});
const pick = (items) => pricedAlternatives(source, [a, b, c], quoteRows(items, now));

test("a related bottle shows the detail price even if a higher quote arrived later", () => {
  const bottle = bottles.whiskyPilot.p25;
  const shilla = { ...row(a, 2, 147561).quotes[0], id: "shilla-" + bottle.shillaSku,
    priceEvidenceUrl: bottle.shillaUrl, usdPrice: 110.5 };
  const lotte = { ...row(a, 1, 159367).quotes[0], storeId: "lotte", usdPrice: 119.34 };
  const pickOffer = (...offers) => relatedProductOffer("p25", offers, now);
  assert.equal(pickOffer(lotte, shilla), shilla);
  assert.equal(pickOffer(shilla, lotte), shilla);
  assert.equal(pickOffer(lotte, { ...shilla, status: "soldout" }), lotte);
  assert.equal(pickOffer(lotte, { ...shilla, id: "wrong-sku" }), lotte);
  assert.equal(pickOffer(lotte, { ...shilla, observedAt: row(a, 26).quotes[0].observedAt }), lotte);
  assert.equal(relatedProductOffer("p25", [shilla, lotte], now + policy.RECENT_OBSERVATION_MS), undefined);
  assert.equal(pickOffer(), undefined);
});

test("a single retailer's updated price replaces its older cheaper price on related cards", () => {
  const older = { ...row(source, 2, 90000).quotes[0], updatedAt: "2026-12-26 13:00" };
  const newer = { ...row(source, 1, 95000).quotes[0], updatedAt: "2026-12-26 14:00" };
  assert.equal(relatedProductOffer(source.id, [older, newer], now), newer);
});

test("a model suggestion can only use that exact catalog row and fresh price", () => {
  const model = product("p101", "WF-1000XM5", "electronics");
  const rows = quoteRows([row(model, 1, 264161)], now);
  assert.equal(searchChoiceRow(model, rows).quotes[0].krwPrice, 264161);
  for (const change of [{ id: "p102" }, { slug: "wrong" }, { volume: "WH-1000XM5" }, { categorySlug: "watch" }]) {
    assert.equal(searchChoiceRow({ ...model, ...change }, rows), undefined);
  }
  assert.equal(searchChoiceRow(model, quoteRows([row(model, 73)], now)), undefined);
  assert.equal(searchChoiceRow(model, []), undefined);
});

test("search heading uses guest prices with their original dates and rejects unavailable offers", () => {
  const stamp = hours => new Date(now - hours * 3600000).toISOString();
  const saved = { storeId: "shilla", priceKrw: 91000, conditionalPriceKrw: 50000, observedAt: stamp(3) };
  const live = { storeId: "lotte", krwPrice: 95000, status: "available", matchScore: 40, observedAt: stamp(0) };
  const older = { ...saved, priceKrw: 70000, observedAt: stamp(24) };
  const displayed = searchHeadlinePrice([], [older, saved], now);
  assert.equal(displayed.priceKrw, 91000);
  assert.equal(displayed.observedAt, stamp(3));
  assert.equal(searchHeadlinePrice([live], [saved], now).priceKrw, 95000);
  for (const change of [{ matchScore: 2 }, { status: "soldout" }, { observedAt: stamp(73) },
    { observedAt: stamp(-2) }, { observedAt: undefined }, { krwPrice: -10 }]) {
    assert.equal(searchHeadlinePrice([{ ...live, ...change }], [], now), undefined);
  }
  assert.equal(searchHeadlinePrice([{ ...live, storeId: "shilla", status: "soldout" }], [saved], now), undefined);
  assert.equal(searchHeadlinePrice([], [saved], now + 70 * 3600000), undefined);
});

test("perfume choices show only their own verified size, never the 75ml EDT guide", () => {
  const edp = product("p116", "75ml", "perfume"), guide = product("p9", "75ml", "perfume");
  const edt = product("p117", "50ml", "perfume");
  const rows = quoteRows([row(guide, 1), row(edp, 72, 275669), row(edt, 73)], now);
  assert.equal(strengthChoiceQuote(edp, rows).krwPrice, 275669);
  assert.equal(strengthChoiceQuote(guide, rows), undefined);
  assert.equal(strengthChoiceQuote(edt, rows), undefined);
  for (const change of [{ id: "p118" }, { slug: "other" }, { categorySlug: "beauty" }, { volume: "50ml" }]) {
    assert.equal(strengthChoiceQuote({ ...edp, ...change }, rows), undefined);
  }
  assert.equal(strengthChoiceQuote(edp, []), undefined);
});

test("use curated groups and skip the original, previously linked products and unrelated spirits", () => {
  const items = [source, a, b, c, product("p31"), product("p32", "750ml")];
  assert.deepEqual(alternativeCandidates(source, items, new Set([b.id])), [a, c]);
  assert.deepEqual(alternativeCandidates(product("p4", "230ml", "beauty"),
    [product("p20", "125ml", "beauty"), product("p24", "75ml", "beauty")], new Set()), []);
});

test("perfume matches only the same volume, with the unverified 75ml size excluded in both directions", () => {
  const perfume = (id, volume) => product(id, volume, "perfume");
  const size = perfume("p9", "75ml"), other = perfume("p116", "75ml"), same = perfume("p14", "50ml");
  assert.equal(alternativeCandidates(size, [other], new Set()).length, 0);
  assert.equal(alternativeCandidates(other, [size], new Set()).length, 0);
  assert.deepEqual(alternativeCandidates(perfume("p1", "50ml"), [same, other, a], new Set()), [same]);
});

test("prefer same bottle size, then the latest observation, with at most two distinct products", () => {
  const result = pick([row(c, 1), row(a, 3), row(b, 2)]);
  assert.deepEqual(result.map(item => item.product.id), [b.id, a.id]);
  assert.equal(result[0].quote.observedAt, row(b, 2).quotes[0].observedAt);
});

test("no stale, invalid or mismatched prices, and no alternatives when the original has a price", () => {
  assert.equal(pick([row(a, 73), row(b, -1), row(c, 2, 0)]).length, 0);
  assert.equal(pick([row({ ...a, slug: "another-sku" }, 1)]).length, 0);
  assert.equal(pick([row(source, 1), row(b, 2)]).length, 0);
  assert.equal(pick([row(a, 72)]).length, 1);
});

test("an unpriced exact match can browse the full category ordered by recent checks", () => {
  const { unpricedCatalogLink } = load("search-alternatives");
  const glasses = product("p7", "Dear 01", "eyewear");
  const others = [product("p8", "RB2140", "eyewear"), product("p33", "OO9406", "eyewear")];
  const link = unpricedCatalogLink(glasses, [glasses, ...others, source], false);
  assert.equal(link.href, "/category/eyewear?sort=recent");
  assert.equal(link.count, 3);
  assert.equal(unpricedCatalogLink(glasses, [glasses, source], false), undefined);
  assert.equal(unpricedCatalogLink(glasses, [glasses, ...others], true), undefined);
  assert.equal(unpricedCatalogLink(product("p9", "75ml", "perfume"),
    [product("p116", "75ml", "perfume")], false), undefined);
});
