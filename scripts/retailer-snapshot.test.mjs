import test from "node:test";
import assert from "node:assert/strict";
import { createRetailerCollector } from "./retailer-snapshot.mjs";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";

import { SHINSEGAE_HOME, whiskyPilot } from "../src/lib/whisky-pilot.mjs";
import { readShinsegaePilotListing } from "../src/lib/shinsegae-pilot-listing.mjs";
import { mergeSnapshotAfterFailure } from "./search-demand.mjs";

const product = { id: "p25", query: "발렌타인 21년 700ml", brand: "발렌타인", volume: "700ml" };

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
