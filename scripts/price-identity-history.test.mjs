import { selectPilotPrices } from "../src/lib/pilot-prices.mjs";
import { shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import { pilotBottle } from "../src/lib/whisky-pilot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as validation from "../src/lib/product-offer-validation.mjs";
import * as time from "../src/lib/observation-policy.mjs";
import { readShillaListingPrices, shillaResultPrice } from "../src/lib/shilla-listing-price.mjs";
import { buildVerifiedHistoryRecord } from "./verified-price-history.mjs";
import { reviewTarget } from "./price-review.mjs";

const standard = { skuNo: "046331000002", code: "287148", userPrice: { guestPrice: 215.65 } };
const fixture = (usd = "158.93", krw = "210,763") => `<li class="product_box"><a data-code="287148"></a>
  <strong class="info_brand">조니워커</strong><p class="info_name">조니워커 블루 750ml</p>
  <div class="info_price"><p class="p_rate"><strong>30%</strong><i class="strike">$227</i></p>
  <p class="p_sum"><strong>$${usd}</strong><i>${krw}원</i></p></div></li>`;
const product = {id: "p26", slug: "johnnie-walker-blue-label-750ml", query: "조니워커 블루라벨 750ml", brand: "Johnnie Walker", volume: "750ml"};
const offer = { priceEvidenceUrl: validation.SHILLA_BLUE_LABEL_LISTING, storeId: "shilla", id: "shilla-046331000002", brand: "조니워커", title: "조니워커 블루 750ml", krwPrice: 210763, usdPrice: 158.93 };
const azure = { ...offer, id: "shilla-046331000096", title: "조니워커 블루라벨 아주르 750ml", krwPrice: 100 };

test("standard Blue Label takes both public amounts from its own visible official card", async () => {
  const prices = await readShillaListingPrices([standard], async () => fixture());
  const row = prices.get(standard.skuNo);
  assert.deepEqual([row.priceUsd, row.priceKrw, row.regularUsdPrice], [158.93, 210763, 227]);
  assert.equal(shillaResultPrice(standard, 1325, prices), row);
  const hidden = fixture().replace('class="p_sum"', 'class="p_sum" style="display:none"');
  for (const html of [hidden, fixture().replace("287148","287149"), fixture().replace("블루 750ml","블루라벨 아주르 750ml"),
    fixture().replace("</li>", "로그인 후 할인가</li>"), fixture("158", "0"), fixture() + fixture("200")]) {
    const missing = await readShillaListingPrices([standard], async () => html);
    assert.equal(shillaResultPrice(standard, 1325, missing), null);
  }
  assert.equal(shillaResultPrice({...standard,code:"different"}, 1325, prices), null);
  assert.equal((await readShillaListingPrices([], () => assert.fail("unrelated product requested a whisky page"))).size, 0);
});

function loadModule(name, requires) {
  const source = fs.readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8");
  const js = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const context = {exports: {}, require(id) { assert.ok(id in requires, id); return requires[id]; }};
  vm.runInNewContext(js, context);
  return context.exports;
}

const types = loadModule("search-types", {});
const bottleProducts = loadModule("single-bottle-products", {});
const points = loadModule("history-points", {"./observation-policy.mjs":time,"./product-offer-validation.mjs":validation,"./search-types":types});
const stamp = "2026-12-04T00:23:02+09:00";
test("scheduled trends use original guest observations and never trust stale summary amounts", () => {
  const row = {priceEvidenceUrl:offer.priceEvidenceUrl,itemId: offer.id, brand: offer.brand, title: offer.title, fetchedAt: stamp, priceKrw: offer.krwPrice, priceUsd: offer.usdPrice, priceBasis:"guest"};
  const history = values => points.scheduledHistoryPoints(product, values, Date.parse(stamp));
  const record = {productId:"p26", shilla:10, observations:{shilla:row}};
  const older = {ts:stamp,shilla:50};
  const marked = (patch) => ({...record, observations:{shilla:{...row,...patch}}});
  assert.equal(history([older,marked({priceBasis:undefined}),marked({priceEvidenceUrl:undefined}),marked({title:azure.title}),marked({itemId:azure.id}),marked({brand:"wrong"}),
    marked({fetchedAt:"2026-02-01T02:00:00Z"}),marked({fetchedAt:"2027-02-01T02:00:00Z"})]).length,0);
  const clean=history([older,record,record,marked({title:azure.title})]);
  assert.equal(clean.length,1);assert.equal(clean[0].offers.length,1);
  assert.equal(clean[0].searchedAt,"2026-12-04 00:23");assert.equal(clean[0].bestKrwPrice,offer.krwPrice);
  const saved=buildVerifiedHistoryRecord(product,{sources:{shilla:{fetchedAt:"2026-12-04T03:15:00+09:00",items:[
    {id:offer.id,brand:offer.brand,title:offer.title,priceEvidenceUrl:offer.priceEvidenceUrl,priceBasis:"guest",fetchedAt:stamp,priceKrw:offer.krwPrice,priceUsd:offer.usdPrice}]}}});
  assert.equal(saved.ts,stamp);
  assert.equal(history([saved])[0].bestKrwPrice,offer.krwPrice);
});

test("search history revalidates old and new offers, also after a concurrent write", async () => {
  const old = { searchedAt: "2026-12-02 11:00", bestKrwPrice:100, bestStoreId:"shilla", offers:[azure,offer] };
  let data = {points:[old]},revision=1,calls=0;
  const store = {
    async getWithMetadata(){return {data,etag:String(revision)};},
    async setJSON(_, next, options){assert.equal(options.onlyIfMatch,String(revision));calls++;revision++;
      if(calls===1){data={points:[old,{...old,searchedAt:"2026-12-03 11:00",offers:[{...offer,krwPrice:200000}]}]};return {modified:false};}
      data=next;return {modified:true};
    }
  };
  const mod = loadModule("price-history",{"./catalog-query":{findKnownProduct:()=>product},"./history-points":points,
    "@netlify/blobs":{getDeployStore:()=>store},"@/lib/search-types":types});
  const input = {query:product.query,searchedAt:"2026-12-04 11:00",offers:[azure,{...offer,krwPrice:215000}]};
  const result=await mod.recordPriceHistory(input,{subject:{type:"product",key:product.slug}});
  assert.equal(calls,2);assert.deepEqual(Array.from(result.points,p=>p.bestKrwPrice),[210763,200000,215000]);
  const rejected = await mod.recordPriceHistory({...input,offers:[azure]}, {subject:{type:"product",key:product.id}});
  assert.equal(rejected.points.length,3);assert.equal(calls,2);
  const wrong=await mod.recordPriceHistory(input,{subject:{type:"product",key:"p1"}});assert.equal(wrong.points.length,0);
});


test("the comparison uses independent retailers, the newest observation per retailer and the 72h/24h boundaries", () => {
  const now = Date.parse(stamp);
  const at = (hours, extraMs=0) => new Date(now - hours * 3600000 - extraMs).toISOString();
  const pick = (...offers) => Array.from(selectPilotPrices("p26", offers, now), item => item.krwPrice);
  const shilla = {...offer, observedAt:at(48), krwPrice:211000};
  const ssg = {...offer, observedAt:at(72), storeId:"shinsegae", id:"shinsegae-102447200008",
    priceEvidenceUrl:"https://www.ssgdfs.com/kr/main/initMain", krwPrice:210000};
  assert.deepEqual(pick(shilla,ssg), [210000,211000]);
  assert.deepEqual(pick({...shilla,observedAt:at(47)},ssg), [211000]);
  assert.deepEqual(pick({...shilla,observedAt:at(71)},{...ssg,observedAt:at(72,1)}), [211000]);
  assert.deepEqual(pick({...shilla,observedAt:at(49),krwPrice:100},shilla), [211000]);
  assert.deepEqual(pick({...ssg,priceEvidenceUrl:undefined},{...shilla,observedAt:at(-1)}), []);
});

function loadPriceDisplay() {
  return loadModule("price-display", {"./search-types": types, "./pilot-prices.mjs": { selectPilotPrices },
    "./whisky-pilot.mjs": { pilotBottle }, "./shinsegae-product-details.mjs": { shinsegaeDetail }});
}

function loadSnapshotView() {
  const display = loadPriceDisplay();
  const stores = ["shilla", "shinsegae"].map(id => ({id, shortName: id, pickupAirports: []}));
  return loadModule("price-snapshot-view", {
    "./single-bottle-products": bottleProducts,
    "./recent-offers": loadModule("recent-offers", { "./price-display": display, "./observation-policy.mjs": time }),
    "./price-display": display, "./whisky-pilot.mjs": { pilotBottle },
    "@/lib/source-policy": {buildOfficialSearchUrl: () => ""},
    "@/lib/site-data": {stores, getStoreById: id => stores.find(store => store.id === id)},
    "@/lib/search-types": types, "./observation-policy.mjs": time,
  });
}

test("the collected snapshot returns the same eligible stores in offers, summary and store status", () => {
  const view = loadSnapshotView();
  const at = hours => new Date(Date.now() - hours * 3600000).toISOString();
  const observed = (store, hours) => {
    const shilla = store === "shilla";
    const fetchedAt = at(hours);
    return {status: shilla ? "ok" : "error", lastCheckedAt: at(1), fetchedAt,
      items: [{id: shilla ? offer.id : "shinsegae-102447200008", fetchedAt,
        priceEvidenceUrl: shilla ? offer.priceEvidenceUrl : "https://www.ssgdfs.com/kr/main/initMain",
        priceUsd: shilla ? 158.93 : 158.90, priceKrw: shilla ? 209952 : 210717}]};
  };
  for (const [hours, count] of [[17, 2], [35, 1]]) {
    const snapshot = {sources: {shilla: observed("shilla", 1), shinsegae: observed("shinsegae", hours)}};
    const result = view.buildSearchResultFromSnapshot(product, snapshot);
    assert.equal(result.offers.length, count);
    assert.equal(result.summary.offerCount, count);
    assert.equal(result.summary.spreadKrwPrice, count === 2 ? 765 : 0);
    assert.equal(result.statuses.find(row => row.storeId === "shinsegae").offerCount, count - 1);
  }
  assert.equal(view.buildSearchResultFromSnapshot(product, null).offers.length, 0);
});

test("home uses the same observation window as search even when an older store is cheaper", () => {
  const view = loadSnapshotView();
  const summaries = loadModule("snapshot-summaries", {
    "./price-display": loadPriceDisplay(),
    "@/lib/price-snapshot-view": view,
    "@/lib/site-data": { getStoreById: id => ({ shortName: id }), formatKrw: value => String(value) },
    "./observation-policy.mjs": time,
  });
  const at = hours => new Date(Date.now() - hours * 3600000).toISOString();
  const snapshot = { sources: {
    shilla: { status: "ok", items: [{ id: offer.id, priceKrw: 209729, priceUsd: 158.93,
      priceEvidenceUrl: offer.priceEvidenceUrl, fetchedAt: at(1) }] },
    shinsegae: { status: "ok", items: [{ id: "shinsegae-102447200008", priceKrw: 209239, priceUsd: 158.56,
      priceEvidenceUrl: "https://www.ssgdfs.com/kr/main/initMain", fetchedAt: at(49) }] },
  }};
  const home = () => summaries.getLowestPriceSummaries([product], { p26: snapshot })[0];
  assert.equal(home().priceKrw, 209729);
  assert.equal(home().storeName, "shilla");
  assert.equal(home().timestamp, view.buildSearchResultFromSnapshot(product, snapshot).offers[0].updatedAt);
  snapshot.sources.shinsegae.items[0].fetchedAt = at(2);
  assert.equal(home().priceKrw, 209239);
  snapshot.sources.shilla.items[0].fetchedAt = at(79);
  snapshot.sources.shinsegae.items[0].fetchedAt = at(80);
  assert.equal(home(), undefined);
});

test("single-bottle comparison rows accept the exact listing checked at each official store", () => {
  for (const [id, slug] of [
    ["p17", "estee-lauder-anr-100ml"],
    ["p12", "bleu-de-chanel-edp-100ml"],
    ["p1", "creed-aventus-50ml"],
  ]) {
    const comparison = bottleProducts.singleBottleProducts[slug];
    for (const store of ["lotte", "shinsegae"]) {
      const target = reviewTarget({ id }, store);
      if (!target) continue;
      assert.ok(comparison.storeOrder.includes(store), slug + " " + store);
      const row = comparison.stores[store];
      assert.equal(row?.offerId, store + "-" + target.code, slug + " " + store);
      assert.equal(row.productUrl, target.url);
    }
  }
});

test("ANR 100ml requires its exact bottle and expires without substituting a conditional price", () => {
  const view = loadSnapshotView();
  const description = { id:"p17", brand:"Estee Lauder", query:"에스티로더 갈색병 100ml", volume:"100ml" };
  const verified = { id:"shilla-001810000515", manufacturerRef:"PG5401" };
  assert.equal(validation.hasPublicPriceEvidence("p17","shilla",verified),true);
  for (const wrong of [{id:"shilla-wrong"}, {manufacturerRef:"set"}, {manufacturerRef:undefined}]) {
    assert.equal(validation.hasPublicPriceEvidence("p17","shilla",{...verified,...wrong}),false);
  }
  for(const age of [12,80]) {
    const stamp = new Date(Date.now()-age*3600000).toISOString();
    const item = {...verified, fetchedAt:stamp,priceUsd:209,priceKrw:275796,conditionalPriceKrw:159962,priceBasis:"guest",
      title:"Advanced Night Repair 100ml",brand:"Estee Lauder",url:"https://www.shilladfs.com/"};
    const data = view.buildSearchResultFromSnapshot(description,{sources:{shilla:{status:"ok",fetchedAt:stamp,items:[item]}}});
    assert.equal(data.offers.length,age===12 ? 1 : 0);
    const [row] = age===12 ? data.offers : data.historicalOffers;
    assert.equal(row.krwPrice,275796);
    assert.equal(row.conditionalPriceKrw,159962);
    assert.equal(row.observedAt,stamp);
  }
});

test("Kiehl's search fallback and daily response carry the same original amount, reference and time through expiry", () => {
  const view = loadSnapshotView();
  const observations = loadModule("search-observations", { "./observation-policy.mjs": time });
  const description = { id: "p20", brand: "Kiehl's", volume: "125ml", query: "키엘 125ml" };
  const { code, url, ref } = shinsegaeDetail(description.id);
  for (const hours of [1, 96]) {
    const stamp = new Date(Date.now() - hours * 3600000).toISOString();
    const item = { id: "shinsegae-" + code, brand: "키엘", title: "울트라 훼이셜 크림 125ML",
      fetchedAt: stamp, priceUsd: 60, priceKrw: 79200, priceBasis: "guest", priceEvidenceUrl: url, manufacturerRef: ref };
    const source = { items: [item], status: "error", error: "request_failed_406", fetchedAt: stamp,
      lastCheckedAt: new Date().toISOString(), searchUrl: url };
    const snapshot = validation.filterVerifiedSnapshot(description, { sources: { shinsegae: source } });
    const result = view.buildSearchResultFromSnapshot(description, snapshot);
    const rows = [...result.offers, ...(result.historicalOffers ?? [])];
    const [fallback] = observations.getSearchObservations(rows);
    assert.equal(result.summary.offerCount, hours === 1 ? 1 : 0);
    assert.equal(result.historicalOffers?.length ?? 0, hours === 1 ? 0 : 1);
    assert.equal(result.sourceHealth.find(source => source.sourceId === "shinsegae").status, "degraded");
    assert.equal(fallback.offer, rows[0]);
    assert.deepEqual([fallback.priceKrw, fallback.observedAt, fallback.offer.manufacturerRef, fallback.offer.sourceUrl],
      [79200, stamp, ref, url]);
  }
});

test("a cheaper historical Kiehl's observation does not hide a newer public amount", () => {
  const view = loadSnapshotView();
  const makeSource = (hours, priceKrw) => ({
    status: "ok", fetchedAt: new Date(Date.now() - hours * 3600000).toISOString(), items: [{ priceKrw }],
  });
  const previous = makeSource(92, 79200);
  const latest = makeSource(2, 79890);
  assert.equal(view.getSnapshotBestItem({ sources: { shilla: latest, shinsegae: previous } }).item.priceKrw, 79890);
  assert.equal(view.getSnapshotBestItem({ sources: { shinsegae: previous } }).item.priceKrw, 79200);
});

test("Jeju pickup is excluded only for the Shilla Aventus 50ml offer", () => {
  const shilla = { id: "shilla", pickupAirports: ["ICN T1", "GMP", "CJU"] };
  const pickup = id => bottleProducts.offerPickupAirports(shilla, id);
  assert.deepEqual(pickup("shilla-162513000012"), ["ICN T1", "GMP"]);
  assert.deepEqual(pickup("shilla-001810000515"), ["ICN T1", "GMP", "CJU"]);
  assert.ok(shilla.pickupAirports.includes("CJU"));
});
