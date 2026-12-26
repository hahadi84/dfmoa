import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as policy from "../src/lib/observation-policy.mjs";

function load(name, dependencies = {}) {
  const source = readFileSync(`src/lib/${name}.ts`, "utf8");
  const exports = {};
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: id => dependencies[id] });
  return exports;
}
const { quoteRows } = load("compare-board", { "./observation-policy.mjs": policy });
const { alternativeCandidates, pricedAlternatives } = load("search-alternatives", {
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
