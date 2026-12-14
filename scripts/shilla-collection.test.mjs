import assert from "node:assert/strict";
import test from "node:test";
import { selectShillaItems } from "./shilla-fetcher.mjs";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";
import { buildVerifiedHistoryRecord } from "./verified-price-history.mjs";
import { selectPilotPrices } from "../src/lib/pilot-prices.mjs";
import { shillaProductIdentity, shillaSearchRows } from "../src/lib/shilla-search-page.mjs";

test("a confirmed zero is distinct from an incomplete store response", () => {
  assert.deepEqual(shillaSearchRows({ pagination: { totalNumberOfResults: 0 } }), []);
  assert.deepEqual(shillaSearchRows({ results: [] }), []);
  for (const invalid of [null, {}, { pagination: { totalNumberOfResults: 1 } }, { results: "blocked" }]) {
    assert.throws(() => shillaSearchRows(invalid), /price_page_format/);
  }
});

const stamp = "2026-12-14T12:00:00+09:00";
const edp = { id: "p116", brand: "Diptyque", volume: "75ml", query: "도손 EDP 75ml" };
const edt = { ...edp, id: "p9", query: "도손 EDT 75ml" };
const pear = { id: "p2", brand: "Jo Malone", volume: "100ml", query: "잉글리쉬 페어 앤 프리지아" };
const bottle = {
  skuNo: "064113000627", code: "5031434", productNameForDisp: "오 드 퍼퓸 도손 75ml",
  brandDisplayName: "딥티크", refNo: "DOSONP75CV1", userPrice: { guestPrice: 206 }, discountPrice: 100,
};
const cologne = {
  skuNo: "084613000034", code: "379141", productNameForDisp: "잉글리쉬 페어 앤 프리지아 코롱",
  brandDisplayName: "조 말론 런던", refNo: "L26L01", userPrice: { guestPrice: 160 },
  prodAttrType: { name: "용량" }, prodAttrValue: "100ml",
};
const pick = (product, ...rows) => selectShillaItems(rows, product.query, product, 1300, new Map(), stamp);

test("Shilla EDP 75 ml requires its SKU, reference, size and concentration through history and display", () => {
  const items = pick(edp, bottle);
  assert.equal(items.length, 1);
  const [item] = items;
  assert.deepEqual([item.manufacturerRef, item.priceKrw, item.conditionalPriceKrw], ["DOSONP75CV1", 267800, 130000]);
  const snapshot = { sources: { shilla: { items, status: "ok", fetchedAt: stamp } } };
  assert.equal(buildVerifiedHistoryRecord(edp, snapshot).observations.shilla.manufacturerRef, "DOSONP75CV1");
  assert.equal(buildVerifiedHistoryRecord(edt, snapshot), null);
  assert.deepEqual(filterVerifiedSnapshot(edt, snapshot).sources.shilla.items, []);
  const offer = { ...item, storeId: "shilla", observedAt: stamp, krwPrice: item.priceKrw, usdPrice: item.priceUsd };
  assert.deepEqual(selectPilotPrices(edp.id, [offer], Date.parse(stamp)), [offer]);
  assert.deepEqual(selectPilotPrices(edt.id, [offer], Date.parse(stamp)), []);
  for (const change of [
    { refNo: undefined }, { refNo: "XM26DOSP75" }, { skuNo: "064113000895" },
    { productNameForDisp: "오 드 뚜왈렛 도손 75ml" }, { productNameForDisp: "오 드 퍼퓸 도손 100ml" },
    { productNameForDisp: "리미티드 오 드 퍼퓸 도손 75ml" }, { hideWonPrice: true },
    { userPrice: undefined }, { brandDisplayName: "다른 브랜드" },
  ]) assert.deepEqual(pick(edp, { ...bottle, ...change }), []);
});

test("only use an unambiguous volume from the same verified Jo Malone cologne SKU", () => {
  const small = { ...cologne, skuNo: "084613000016", refNo: "L26K01", prodAttrValue: "30ml", userPrice: {guestPrice: 72} };
  const items = pick(pear, small, { ...cologne, prodAttrValue: "100 ML" });
  assert.deepEqual(items.map(i => [i.id, i.title, i.priceUsd]), [
    ["shilla-084613000034", "잉글리쉬 페어 앤 프리지아 코롱 100ml", 160],
  ]);
  assert.equal(new URL(items[0].url).searchParams.get("text"), cologne.productNameForDisp);
  for (const change of [
    { prodAttrType: { name: "색상" } }, { prodAttrValue: undefined, productCapacity: 100 },
    { prodAttrValue: "100ml + 30ml" }, { prodAttrValue: "30ml" }, { skuNo: small.skuNo }, { refNo: small.refNo },
    { productNameForDisp: cologne.productNameForDisp + " 30ml" },
    { productNameForDisp: "잉글리쉬 페어 앤 프리지아 바디 핸드 로션 100ml" },
    { productNameForDisp: cologne.productNameForDisp + " 듀오 세트" },
  ]) assert.deepEqual(pick(pear, { ...cologne, ...change }), []);
  assert.equal(shillaProductIdentity({ ...cologne, productNameForDisp: "코롱 30ml" }), null);
});

test("only a genuine miss can trigger another query, never a denial or malformed page", async t => {
  const queries = [];
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /");
    if (url.endsWith("/ajaxProducts")) return Response.json(queries.at(-1) === "도손"
      ? { results: [bottle] } : { pagination: { totalNumberOfResults: 0 } });
    const query = new URL(url).searchParams.get("text");
    queries.push(query);
    if (/^\d+$/.test(query)) return new Response("", { status: Number(query) });
    if (query === "login") return new Response("<html></html>");
    return new Response('<input name="CSRFToken" value="public"><input id="exchangeRate" value="1300">',
      { headers: { "set-cookie": "guest=fixture" } });
  });
  const { fetchShillaPrices } = await import("./shilla-fetcher.mjs?test-scheduled");
  const product = { ...edp, slug: "diptyque-do-son-edp-75ml", aliases: ["도손", "다른 이름"] };
  for (const word of ["403", "406", "429", "login"]) {
    const result = await fetchShillaPrices(word, { product });
    assert.deepEqual(result.attempted_queries, [word]);
    assert.equal(result.status, "error");
  }
  const recovered = await fetchShillaPrices("no matches", { product });
  assert.deepEqual(recovered.attempted_queries, ["no matches", "도손"]);
  assert.equal(recovered.items[0].manufacturerRef, "DOSONP75CV1");
  assert.deepEqual(queries, ["403", "406", "429", "login", "no matches", "도손"]);
});
