import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as text from "../src/lib/catalog-text.mjs";
import { isRelatedProductOffer, isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { selectShillaItems } from "./shilla-fetcher.mjs";
import { suggestionAvailability } from "../src/lib/suggestion-availability.mjs";
import { createHash } from "node:crypto";

function loadCatalogModule(name, dependencies = {}) {
  const source = readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require(id) {
    assert.ok(Object.hasOwn(dependencies, id), id);
    return dependencies[id];
  } });
  return exports;
}

const data = loadCatalogModule("site-data");
const catalog = loadCatalogModule("catalog-query", {
  "./brand-directory": loadCatalogModule("brand-directory"), "./site-data": data, "./catalog-text.mjs": text,
});
const { getSearchSuggestions } = loadCatalogModule("search-suggestions", {
  "./catalog-query": catalog, "./catalog-text.mjs": text, "@/lib/site-data": data, "@/lib/seo-content": { brandLandings: [] },
});

const variants = loadCatalogModule("catalog-variants", {
  "./brand-directory": loadCatalogModule("brand-directory"), "./catalog-query": catalog, "./site-data": data, "./catalog-text.mjs": text,
});

test("alternative specifications link to the same family and never enter exact search", () => {
  for (const [q, id] of [
    ["갈색병 50ml", "p17"], ["에스티로더 갈색병 50ml", "p17"], ["CREED Aventus 100ml", "p1"],
    ["Dior Sauvage Parfum 100ml", "p13"], ["디올 소바쥬 EDT 50ml", "p13"], ["발렌타인 21년 500ml", "p25"],
  ]) {
    assert.equal(catalog.findKnownProduct(q), undefined, q);
    assert.deepEqual(Array.from(variants.findOtherSpecs(q), p => p.id), [id], q);
    assert.ok(variants.collectionRequestQuery(q), q);
  }
  for (const q of ["갈색병 100ml", "어벤투스 코롱 100ml", "발렌타인 17년 500ml", "크리드 100ml", "갈색병 50ml 2개", "디올 100ml"]) {
    assert.equal(variants.findOtherSpecs(q).length, 0, q);
  }
  for (const q of ["갈색병 100ml", "50ml", "test@example.com 50ml", "010-1234-5678 50ml", "디올 50ml"]) {
    assert.equal(variants.collectionRequestQuery(q), undefined, q);
  }
});

test("autocomplete counts distinct recent public-price stores and dates the observation in Korea", () => {
  const now = Date.parse("2026-12-07T01:00:00Z");
  const row = (storeId, observedAt, krwPrice = 100) => ({ storeId, observedAt, krwPrice });
  const recent = row("shilla", "2026-12-06T23:00:00Z");
  assert.equal(suggestionAvailability([recent, recent, row("lotte", "2026-12-05T20:00:00Z")], now), "신라 1곳 · 12월 7일 확인");
  assert.equal(suggestionAvailability([recent, row("shinsegae", "2026-12-06T12:00:00Z")], now), "2곳 가격 비교 가능 · 12월 7일 확인");
  assert.equal(suggestionAvailability([row("lotte", "2026-12-03T00:00:00Z"), { conditionalPriceKrw: 50 }, row("shilla", recent.observedAt, 0)], now), "최근 확인가 없음");
});

test("independent requests prioritize a private collection, deduplicate equivalent units and expire", async () => {
  const values = new Map();
  const store = {
    async setJSON(k, v) { if (!values.has(k)) values.set(k, v); },
    async list({prefix}) { return {blobs: [...values.keys()].filter(k => k.startsWith(prefix)).map(key => ({key}))}; },
    async get(k) { return values.get(k); },
  };
  const queue = loadCatalogModule("variant-demand", {
    "node:crypto": { createHash }, "./catalog-text.mjs": text, "./catalog-variants": variants,
    "./search-demand": { kstDay: date => new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 10) },
  });
  const today = new Date("2026-12-07T01:00:00Z"), yesterday = new Date(today - 86400000);
  const vote = (q, browser, date = today) => queue.voteForVariant(q, browser, store, date);
  const searches = [];
  const search = async q => { searches.push(q); return {statuses: [], relatedOffers: [{id: "unverified"}]}; };
  await vote("갈색병 50ml", "a", yesterday);
  await vote("에스티로더 갈색병 5cl", "a");
  assert.equal(await queue.collectRequestedVariant(store, search, today), undefined);
  for (const browser of ["b", "c"]) await vote("Advanced Night Repair 0.05L", browser);
  for (const browser of ["b", "c"]) await vote("디올 소바쥬 EDT 50ml", browser);
  await queue.collectRequestedVariant(store, search, today);
  await queue.collectRequestedVariant(store, search, today);
  assert.equal(await queue.collectRequestedVariant(store, search, today), undefined);
  assert.deepEqual(searches, ["에스티로더 갈색병 50ml", "디올 소바쥬 edt 50ml"]);
  assert.equal(await queue.collectRequestedVariant(store, search, new Date("2026-12-14T01:00:00Z")), undefined);
});

test("every catalog product resolves from its canonical query, including numeric retailer SKUs", () => {
  for (const p of data.products) {
    assert.equal(catalog.findKnownProduct(p.query)?.id, p.id, p.query);
    assert.equal(catalog.searchProducts(p.query)[0]?.product.id, p.id, p.query);
    assert.equal(getSearchSuggestions(p.query)[0]?.productId, p.id, p.query);
  }
});

test("equivalent sizes, rearranged names and shopping words resolve to the same product", () => {
  for (const [query, id] of [
    ["발렌타인 21년산 70cl", "p25"], ["조니워커 블루라벨 0.75L", "p26"],
    ["크리드 어벤투스 50 ml 면세점 가격", "p1"], ["조 말론 100ml 잉글리쉬 페어", "p2"],
    ["갈색병100ml가격", "p17"], ["소니 wf 1000 xm5", "p101"], ["소니 WH1000XM5", "p92"],
  ]) {
    assert.equal(catalog.findKnownProduct(query)?.id, id, query);
    assert.deepEqual(Array.from(getSearchSuggestions(query)).filter(s => s.type === "product").map(s => s.productId), [id], query);
    assert.equal(catalog.searchProducts(query)[0]?.product.id, id, query);
  }
});

test("a shared size or prefix cannot substitute another variant, model, accessory or pack", () => {
  for (const q of ["아무향수 100ml", "에스티로더 갈색병 50ml", "갈색병 100ml 2개",
    "WF-1000XM5 케이스", "소니 WF-1000XM6", "발렌타인 17년 700ml", "어벤투스 코롱 50ml", "크리드 어벤투스 5 0ml"]) {
    assert.equal(catalog.findKnownProduct(q), undefined, q);
    assert.equal(catalog.searchProducts(q).length, 0, q);
    assert.equal(getSearchSuggestions(q).filter(s => s.type === "product").length, 0, q);
  }
});

test("mixed Korean and English labels resolve to the same catalog item on submit and in autocomplete", () => {
  for (const [query, id] of [
    ["발렌타인 21YO 70cl", "p25"], ["로얄살루트 21-year-old 0.7L", "p29"],
    ["디올 소바쥬 EDP 100ml", "p13"], ["블루 드 샤넬 eau de parfum 100ml", "p12"],
    ["딥티크 도손 EDT 75ml", "p9"], ["디프티크 도손 오드뚜왈렛 75ml", "p9"],
    ["딥디크 도손 오 드 뚜왈렛 75ml", "p9"], ["딥티크 도손 오 드 뚜왈렛 75ml", "p9"],
    ["딥티크 도손 EDP 75ml", "p116"], ["도손 EDP 75ml", "p116"], ["딥디크 도손 오드퍼퓸 75ml", "p116"],
    ["DOSONP75CV1", "p116"], ["키엘 125ml", "p20"], ["S0666100", "p20"],
    ["S0666105", "p20"], ["DOSON50V2", "p117"], ["DOSON100V2", "p118"],
    ["딥티크 도손 EDT 50ml", "p117"], ["도손 EDT 100ml", "p118"],
    ["NJ0150-81L", "p52"], ["NJ0150-81Z", "p52"],
    ["SK2 피테라 에센스 230ml", "p4"], ["에스케이투 피테라 에센스 230ml", "p4"],
  ]) {
    assert.equal(catalog.findKnownProduct(query)?.id, id, query);
    assert.deepEqual(Array.from(catalog.searchProducts(query), row => row.product.id), [id], query);
    assert.deepEqual(Array.from(getSearchSuggestions(query)).filter(row => row.type === "product").map(row => row.productId), [id], query);
  }
});

test("an explicit age or fragrance concentration must match even for suggestions", () => {
  for (const query of ["발렌타인 1년 700ml", "발렌타인 1YO 70cl", "Dior Sauvage Parfum 100ml",
    "디올 소바쥬 퍼퓸 100ml", "디올 소바쥬 EDT 100ml", "딥티크 도손 EDP 50ml", "딥티크 도손 EDT 30ml",
    "도손 EDP 100ml", "키엘 수분크림 리필 125ml"]) {
    assert.equal(catalog.findKnownProduct(query), undefined, query);
    assert.equal(catalog.searchProducts(query).length, 0, query);
    assert.equal(getSearchSuggestions(query).filter(row => row.type === "product").length, 0, query);
  }
  for (const term of ["SK2", "EDT", "오드뚜왈렛", "21 years old", "100ml"]) {
    assert.equal(catalog.findKnownProduct(term), undefined, term);
  }
  const ballantines = data.products.find(p => p.id === "p25");
  for (const [title, eligible] of [
    ["Ballantine's 21-Year-Old 70cl", true], ["발렌타인 1년 700ml", false],
    ["발렌타인 121년 700ml", false], ["발렌타인 21년 750ml", false],
  ]) {
    assert.equal(isVerifiedProductOffer(ballantines, { brand: "발렌타인", title }), eligible, title);
  }
});

test("Do Son without a concentration offers a choice, and each 75ml detail links to its sibling", () => {
  for (const q of ["딥티크 도손 75ml", "Diptyque Do Son 75ml"]) {
    assert.equal(catalog.findKnownProduct(q), undefined, q);
    assert.deepEqual(Array.from(variants.findStrengthChoices(q), product => product.id).sort(), ["p116", "p9"], q);
  }
  const edt = catalog.findKnownProduct("도손 EDT 75ml");
  const edp = catalog.findKnownProduct("도손 EDP 75ml");
  assert.deepEqual(Array.from(variants.findOtherSpecs(edt.query), item => item.id), [edp.id, "p117", "p118"]);
  assert.deepEqual(Array.from(variants.findOtherSpecs(edp.query), item => item.id), [edt.id, "p117", "p118"]);
  assert.equal(catalog.findKnownProduct("도손"), undefined);
  assert.deepEqual(Array.from(variants.findStrengthChoices("도손"), item => item.id), ["p116", "p117", "p118", "p9"]);
  assert.equal(catalog.findKnownProduct("도손 EDT"), undefined);
  assert.deepEqual(Array.from(variants.findStrengthChoices("도손 EDT"), item => item.id), ["p117", "p118", "p9"]);
});

test("retailer titles must establish the requested concentration before their prices can be compared", () => {
  const dior = data.products.find(p => p.id === "p13");
  for (const [title, eligible] of [
    ["Sauvage Eau de Parfum 100ml", true], ["소바쥬 오드퍼퓸 100ml", true],
    ["Sauvage Eau de Toilette 100ml", false], ["소바쥬 퍼퓸 100ml", false],
    ["Sauvage Extrait de Parfum 100ml", false], ["Sauvage 100ml", false],
    ["Sauvage EDP / EDT 100ml", false],
  ]) {
    assert.equal(text.matchesRequestedOptions("디올 소바쥬 EDP 100ml", title), eligible, title);
    assert.equal(isVerifiedProductOffer(dior, { brand: "Dior", title }), eligible, title);
  }
});

test("retailer results respect exact quantities, equivalent units and requested product options", () => {
  const p = data.products.find(product => product.id === "p25");
  for (const [size, match] of [["70cl", true], ["0.7L", true], ["0.75L", false], ["1,700ml", false], ["0.7L + 50ml", false]]) {
    assert.equal(isVerifiedProductOffer(p, { title: "발렌타인 21년 " + size, brand: "발렌타인" }), match, size);
  }
  for (const [query, title, match] of [
    ["Aventus 50ml", "AVENTUS 150ml", false], ["Aventus 50ml", "AVENTUS 5cl", true],
    ["갈색병 100ml 2개", "Advanced Night Repair 100ml", false], ["갈색병 100ml 2개", "ANR 100ml DUO", true],
    ["소니 WF 1000 XM5", "WH-1000XM5", false], ["WF-1000XM5 케이스", "WF-1000XM5/S", false],
    ["어벤투스 코롱 50ml", "AVENTUS COLOGNE 50ml", true],
    ["500ml", "1,500ml", false], ["1.5L", "1,500ml", true],
    ["갈색병 100mlx2", "ANR 50ml DUO", false], ["발렌타인 17년 70cl", "Ballantines 21YO 700ml", false],
  ]) assert.equal(text.matchesRequestedOptions(query, title), match, query + " / " + title);
});

test("Blue Label special editions stay out of standard prices and unrelated items stay out of the family", () => {
  const whisky = data.products.find(p => p.id === "p26");
  for (const name of ["조니워커 블루라벨 아주르", "Johnnie Walker Blue Label Ghost and Rare", "조니워커 블루라벨 고스트 앤 레어"]) {
    const item = { brand: "조니워커", title: name + " 750ml" };
    assert.equal(isVerifiedProductOffer(whisky, item), false, name);
    assert.equal(isRelatedProductOffer(whisky, item), true, name);
  }
  assert.equal(isVerifiedProductOffer(whisky, { brand: "조니워커", title: "조니워커 블루라벨 750ml" }), true);
  assert.equal(isVerifiedProductOffer(whisky, { brand: "조니워커", title: "조니워커 블루 750ml" }), true);
  assert.equal(isVerifiedProductOffer(whisky, { brand: "Johnnie Walker", title: "Johnnie Walker Blue Label Blended Scotch Whisky 40% 75cl" }), true);
  assert.equal(isVerifiedProductOffer(data.products.find(p => p.id === "p1"), { brand: "CREED", title: "CREED PFM Absolu Aventus 50ml" }), false);
  assert.equal(isRelatedProductOffer(data.products.find(p => p.id === "p1"), { brand: "CREED", title: "Bois du Portugal 50ml" }), false);
  assert.equal(isRelatedProductOffer(data.products.find(p => p.id === "p25"), { brand: "아벨라워", title: "아벨라워 21년 700ml" }), false);
});

test("the scheduled Shilla collector checks product identity before selecting three results", () => {
  const whisky = data.products.find(p => p.id === "p26");
  const rows = ["조니워커 블루라벨 아주르", "조니워커 블루라벨 고스트", "조니워커 블루라벨 양띠", "조니워커 블루"]
    .map((name, index) => ({
      skuNo: index === 3 ? "046331000002" : String(index), code: index === 3 ? "287148" : String(index), productNameForDisp: name + " 750ml", brandName: "조니워커", userPrice: { salePrice: 200 },
    }));
  const selected = selectShillaItems(rows, whisky.query, whisky, 1300, new Map(), "2026-12-03", new Map([["046331000002", {priceBasis: "guest", priceKrw: 200000, priceUsd: 150}]]));
  assert.deepEqual(selected.map(item => item.title), ["조니워커 블루 750ml"]);
});
