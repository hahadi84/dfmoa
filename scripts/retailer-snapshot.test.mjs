import test from "node:test";
import assert from "node:assert/strict";
import { createRetailerCollector, readShinsegaeDetail } from "./retailer-snapshot.mjs";
import { shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import { buildVerifiedHistoryRecord } from "./verified-price-history.mjs";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";

import { SHINSEGAE_HOME, whiskyPilot } from "../src/lib/whisky-pilot.mjs";
import { readShinsegaePilotListing } from "../src/lib/shinsegae-pilot-listing.mjs";
import { mergeSnapshotAfterFailure } from "./search-demand.mjs";

const product = { id: "p25", query: "발렌타인 21년 700ml", brand: "발렌타인", volume: "700ml" };

const cream = { id: "p20", brand: "Kiehl's", volume: "125ml", query: "키엘 울트라 훼이셜 크림 125ml" };
const perfume = { id: "p116", brand: "Diptyque", volume: "75ml", query: "딥티크 도손 오 드 퍼퓸 75ml" };
const edt = { ...perfume, id: "p9", query: "딥티크 도손 오 드 뚜왈렛 75ml" };
function detailPage(product) {
  const listing = shinsegaeDetail(product.id);
  const [brand, title] = product === cream ? ["키엘", "울트라 훼이셜 크림 125ML"] : ["딥티크", "오 드 퍼퓸 도손 75ml"];
  return `<div class="prInfo"><h2 class="name"><em><a>${brand}<b>${product.brand}</b></a></em><span>${title}</span></h2>
    <div class="priceInfoFlat"><div class="inWrap"><span class="tit">판매가</span>
    <em class="info"><span class="dollarNum">$63.21</span><span class="saleNum">83,271<b>원</b></span></em></div>
    <div class="inWrap"><span class="tit">할인가</span>로그인 후 최대혜택 $1</div></div></div>
    <div id="dtlInfo"><div class="infoCode"><div class="code"><span>Ref.NO<em>${listing.ref}</em></span>
    <span>상품 코드<em>${listing.code}</em></span></div></div></div>`;
}

test("scheduled detail reads bind both visible guest amounts to the exact retailer code and manufacturer reference", async () => {
  for (const product of [cream, perfume]) {
    const listing = shinsegaeDetail(product.id);
    const collect = createRetailerCollector(async url => {
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /");
      return new Response(url === listing.url ? detailPage(product) : "");
    });
    const source = (await collect(product)).find(row => row.store === "shinsegae");
    const verified = filterVerifiedSnapshot(product, { sources: { shinsegae: source } });
    assert.equal(source.status, "ok");
    const [item] = verified.sources.shinsegae.items;
    assert.deepEqual([item.manufacturerRef, item.priceUsd, item.priceKrw, item.fetchedAt, item.priceEvidenceUrl],
      [listing.ref, 63.21, 83271, source.fetchedAt, listing.url]);
    assert.equal(buildVerifiedHistoryRecord(product, verified).observations.shinsegae.manufacturerRef, listing.ref);
  }
});

test("EDT cannot inherit an EDP listing or price history, even when a source mislabels the concentration", () => {
  const stamp = "2026-12-11T10:00:00Z";
  const html = detailPage(perfume);
  for (const invalid of [
    html.replace("오 드 퍼퓸", "오 드 뚜왈렛"), html.replace("75ml", "100ml"), html.replace("DOSONP75CV1", "OTHER"),
    html.replace("103988000079", "103988000078"), html.replace("도손", "오르페옹"), html.replace("판매가", "회원가"),
    html.replace('class="saleNum"', 'hidden class="saleNum"'), html.replace("판매가", "로그인 후 판매가"),
    html.replace("83,271", "판매 종료"), html.replace("오 드 퍼퓸", "오 드 퍼퓸/오 드 뚜왈렛"),
  ]) assert.deepEqual(readShinsegaeDetail(invalid, perfume, stamp), []);
  const [item] = readShinsegaeDetail(html, perfume, stamp);
  for (const candidate of [item, { ...item, title: "오 드 뚜왈렛 도손 75ml" }, { ...item, manufacturerRef: undefined }]) {
    const snapshot = { sources: { shinsegae: { status: "ok", fetchedAt: stamp, items: [candidate] } } };
    assert.deepEqual(filterVerifiedSnapshot(edt, snapshot).sources.shinsegae.items, []);
    assert.equal(buildVerifiedHistoryRecord(edt, snapshot), null);
  }
});

test("a blocked direct read keeps the last public observation time and cannot create a new history point", () => {
  const stamp = "2026-12-11T10:00:00Z";
  const retry = "2026-12-15T08:00:00Z";
  const previous = { productId: cream.id, sources: { shinsegae: { status: "ok", fetchedAt: stamp,
    items: readShinsegaeDetail(detailPage(cream), cream, stamp) } } };
  const failure = { productId: cream.id, sources: { shinsegae: { status: "error", error: "request_failed_406",
    searchUrl: shinsegaeDetail(cream.id).url, fetchedAt: retry, items: [] } } };
  const merged = mergeSnapshotAfterFailure(previous, failure);
  assert.equal(merged.sources.shinsegae.lastCheckedAt, retry);
  assert.equal(merged.sources.shinsegae.status, "error");
  assert.equal(merged.sources.shinsegae.items[0].fetchedAt, stamp);
  assert.equal(merged.fetchedAt, stamp);
  assert.equal(buildVerifiedHistoryRecord(cream, failure), null);
  for (const error of ["product_match_failed", "request_failed_404", "robots_or_terms_restricted"]) {
    failure.sources.shinsegae.error = error;
    assert.deepEqual(mergeSnapshotAfterFailure(previous, failure).sources.shinsegae.items, []);
  }
});

test("robots denial, challenged request and exact-size retail result stay distinct", async () => {
  const searches = [];
  const collect = createRetailerCollector(async url => {
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\n" + (url.includes("lotte") ? "Disallow: /" : "Allow: /"));
    searches.push(url);
    if (url.includes("ssgdfs")) return new Response("", { status: 406 });
    return new Response(["발렌타인 21년 700ml", "발렌타인 21년 500ml", "발렌타인 글렌버기 21년 700ml"].map((title, index) =>
      '<div class="prd_tit2" data-gooscd="' + index + '" data-goosnm="' + title + '" data-brannm="발렌타인"><a href="/product/' + index + '"></a><i class="sale">$90</i><i class="won">120,000원</i></div>').join(""));
  });
  const [lotte, ssg, hyundai] = await collect(product);
  assert.equal(searches.length, 2);
  assert.equal(lotte.queryAttempted, false);
  assert.equal(ssg.queryAttempted, true);
  assert.equal(ssg.httpStatus, 406);
  const { items } = filterVerifiedSnapshot(product, { sources: { hyundai } }).sources.hyundai;
  assert.deepEqual(items.map(item => [item.title, item.priceUsd, item.priceKrw]), [[product.query, 90, 120000]]);
});

test("an allowed search with no matching price records an actual attempt", async () => {
  const collect = createRetailerCollector(async url => new Response(url.endsWith("/robots.txt") ? "User-agent: *\nAllow: /" : "<main></main>"));
  for (const source of await collect({ ...product, id: "non-pilot" })) {
    assert.equal(source.queryAttempted, true);
    assert.equal(source.error, "product_match_failed");
    assert.deepEqual(source.items, []);
  }
});

test("a denied search is not repeated but a separately permitted official detail can still be checked", async () => {
  let searches = 0;
  const collect = createRetailerCollector(async url => {
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /");
    if (url === shinsegaeDetail(cream.id).url) return new Response(detailPage(cream));
    if (url.includes("ssgdfs")) { searches++; return new Response("", { status: 406 }); }
    return new Response("<main></main>");
  });
  const ssg = async input => (await collect(input)).find(s => s.store === "shinsegae");
  assert.equal((await ssg(edt)).httpStatus, 406);
  const held = await ssg({ ...edt, id: "another", query: "다른 상품" });
  assert.deepEqual([held.queryAttempted, held.error, held.items, held.attempted_queries], [false, "request_failed_406", [], []]);
  assert.equal(searches, 1);
  assert.equal((await ssg(cream)).status, "ok");
});

const card = (bottle, won = "140,001원", usd = "$100") => `<div class="prodCont">
  <a onclick="goDetail({goos_cd : '${bottle.ssgCode}'})"></a><span class="brandName">${bottle.brand}</span>
  <span class="prodName">${bottle.title}</span><span class="saleDollar">${usd}</span><i class="saleWon">${won}</i></div>`;

test("the pilot collector shares a public listing and records the exact displayed currencies and code for each bottle", async () => {
  let requests = 0;
  const collect = createRetailerCollector(async url => {
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\\nAllow: /");
    if (url !== SHINSEGAE_HOME) return new Response("<main/>");
    requests++;
    return new Response(card(whiskyPilot.p25) + card(whiskyPilot.p26));
  });
  for (const [id, bottle] of Object.entries(whiskyPilot)) {
    const sources = await collect({ ...product, id, query: bottle.title });
    const source = sources.find(row => row.store === "shinsegae");
    assert.equal(source.status, "ok");
    const [item] = source.items;
    assert.deepEqual([item.id, item.priceUsd, item.priceKrw, item.priceEvidenceUrl],
      ["shinsegae-" + bottle.ssgCode, 100, 140001, SHINSEGAE_HOME]);
    assert.equal(source.fetchedAt, item.fetchedAt);
  }
  assert.equal(requests, 1);
});

test("rotation, ambiguous prices and malformed listings have different outcomes", () => {
  const bottle = whiskyPilot.p25;
  const observedAt = "2026-12-03T15:00:00Z";
  const read = html => readShinsegaePilotListing(html, observedAt);
  assert.throws(() => read("<main/>"), /price_page_format/);
  assert.equal(read(card(whiskyPilot.p26)).has(bottle.ssgCode), false);
  for (const html of [card(bottle,""), card(bottle,"140,001원",""), card(bottle).replace('class="saleWon"', 'hidden class="saleWon"'),
    card(bottle).replace(bottle.title, "발렌타인 21년 500ml"), card(bottle).replace("</div>", "회원 전용</div>"),
    card(bottle) + card(bottle,"130,000원")]) assert.equal(read(html).get(bottle.ssgCode), null);
  const item = read(card(bottle)).get(bottle.ssgCode);
  const previous = { sources: { shinsegae: { fetchedAt: observedAt, items: [item] } } };
  function retry(fetchedAt, error) {
    return mergeSnapshotAfterFailure(previous, { productId:"p25",sources:{shinsegae:{status:"error",fetchedAt,error,items:[]}} }).sources.shinsegae;
  }
  const missing = retry("2026-12-04T00:00:00Z", "listing_not_featured");
  assert.equal(missing.fetchedAt, observedAt);
  assert.equal(missing.lastCheckedAt, "2026-12-04T00:00:00Z");
  assert.deepEqual(retry("2026-12-06T15:00:01Z","listing_not_featured").items,[]);
  assert.deepEqual(retry("2026-12-04T00:00:00Z","product_match_failed").items,[]);
});
