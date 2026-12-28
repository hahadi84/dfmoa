import test from "node:test";
import assert from "node:assert/strict";
import { createRetailerCollector } from "./retailer-snapshot.mjs";
import { buildSnapshot, loadSiteData } from "./snapshot-prices.mjs";
import { buildVerifiedHistoryRecord } from "./verified-price-history.mjs";
import { summarizeCollection, collectionReport } from "./price-diagnostics.mjs";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";
import { readShinsegaePilotListing } from "../src/lib/shinsegae-pilot-listing.mjs";
import { shinsegaeDetail, SHINSEGAE_BEAUTY as beauty, SHINSEGAE_LIQUOR as liquor } from "../src/lib/shinsegae-product-details.mjs";
import { SHINSEGAE_HOME as home, whiskyPilot } from "../src/lib/whisky-pilot.mjs";

const catalog = loadSiteData().products;
const product = id => catalog.find(p => p.id === id);
const bottle = whiskyPilot.p26;
const serum = shinsegaeDetail("p17");
const other = '<div class="prodCont"><span>다른 상품</span></div>';
function card(code, ref, brand, title) {
  return `<div class="prodCont"><a onclick="goDetail({goos_cd:'${code}'})"
    data-prop-item_id="${code}" data-prop-item_ref_no="${ref}"></a>
    <span class="brandName">${brand}</span><span class="prodName">${title}</span>
    <span class="saleDollar">$120.50</span><i class="saleWon">160,900원</i></div>`;
}
const blue = card(bottle.ssgCode, "", bottle.brand, bottle.title);
const repair = card(serum.code, serum.ref, "에스티 로더", "Advanced Night Repair 어드밴스드 나이트 리페어 100ml");
function run(pages, rules = "Allow: /") {
  const requests = [];
  const collect = createRetailerCollector(async url => {
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\n" + rules);
    requests.push(url);
    const body = pages[url];
    return typeof body === "string" ? new Response(body) : new Response(null, { status: body ?? 404 });
  });
  return { requests, get: async id => (await collect(product(id), ["shinsegae"]))[0] };
}

test("both categories use one shared read each, carrying their evidence and original time into history", async () => {
  const { requests, get } = run({ [home]: other, [liquor]: blue, [beauty]: repair });
  for (const [id, url] of [["p17", beauty], ["p26", liquor]]) {
    const [source, same] = await Promise.all([get(id), get(id)]);
    assert.equal(source.status, "ok");
    assert.equal(source.searchUrl, url);
    assert.equal(same.fetchedAt, source.fetchedAt);
    const snapshot = buildSnapshot(product(id), [source]);
    const row = buildVerifiedHistoryRecord(product(id), snapshot).observations.shinsegae;
    assert.deepEqual([row.sourceUrl, row.fetchedAt, row.priceUsd, row.priceKrw], [url, source.fetchedAt, 120.5, 160900]);
    source.items[0].priceEvidenceUrl = url === beauty ? liquor : beauty;
    assert.equal(buildVerifiedHistoryRecord(product(id), snapshot), null);
  }
  assert.deepEqual(requests, [home, beauty, liquor]);
});

test("a beauty product can use the homepage first, without whisky or a detail request", async () => {
  const { get, requests } = run({ [home]: repair + blue });
  const a = await get("p17"), b = await get("p26");
  assert.equal(a.items[0].manufacturerRef, "PG5401");
  assert.equal(a.fetchedAt, b.fetchedAt);
  assert.deepEqual(requests, [home]);
});

test("only exact guest cards on approved pages qualify, including for the 100 ml serum", () => {
  assert.throws(() => readShinsegaePilotListing(repair, "", beauty + "?login=1"), /unknown_listing/);
  assert.equal(readShinsegaePilotListing(blue, "", beauty).size, 0);
  for (const html of [repair.replace("PG5401", "PLW501"), repair.replace("100ml", "50ml"),
    repair.replace("에스티 로더", "키엘"), repair.replace("</div>", "재입고</div>"),
    repair.replace("saleWon", "saleWonExtra"), repair.replace("$120.50", "회원가 $110"),
    repair.replace("</div>", '<i class="saleWon">12원</i></div>'), repair + repair.replace("$120.50", "$1")]) {
    const candidate = readShinsegaePilotListing(html, "2026-12-28T20:49:00Z", beauty).get(serum.code);
    const raw = { sources: { shinsegae: { items: candidate ? [candidate] : [] } } };
    assert.deepEqual(filterVerifiedSnapshot(product("p17"), raw).sources.shinsegae.items, []);
  }
});

test("no category lookup after home denial, conflict, format error or a robots restriction", async () => {
  for (const response of [401, 403, 406, 429, "<main/>", blue + blue.replace("$120.50", "$1")]) {
    const { get, requests } = run({ [home]: response, [liquor]: blue });
    assert.equal((await get("p26")).items.length, 0);
    assert.deepEqual(requests, [home]);
  }
  const { get, requests } = run({ [home]: other, [liquor]: blue }, "Disallow: /kr/shop/");
  assert.equal((await get("p26")).categoryCheck.error, "robots_or_terms_restricted");
  assert.deepEqual(requests, [home]);
});

test("a category refusal is recorded once and never manufactures a price, a 429 stops the whole store", async () => {
  const { get, requests } = run({ [home]: other, [liquor]: 406, [beauty]: 429 });
  for (const id of ["p25", "p26"]) {
    const source = await get(id);
    assert.equal(source.categoryCheck.httpStatus, 406);
    assert.equal(source.error, "listing_not_featured");
    assert.equal(buildVerifiedHistoryRecord(product(id), buildSnapshot(product(id), [source])), null);
  }
  assert.equal((await get("p17")).httpStatus, 429);
  assert.equal((await get("p15")).queryAttempted, false);
  assert.deepEqual(requests, [home, liquor, beauty]);
});

test("diagnostics separate a shared category response from prices found on a detail page", async () => {
  const { get } = run({ [home]: other, [liquor]: 406, [beauty]: repair });
  const sources = await Promise.all(["p25", "p26", "p17"].map(get));
  const detailOnly = { ...sources[2], items: [{ ...sources[2].items[0], priceEvidenceUrl: serum.url }] };
  const summary = summarizeCollection([...sources, detailOnly].map(shinsegae => ({ sources: { shinsegae } })));
  assert.equal(summary.stores.shinsegae.fresh, 2);
  const report = collectionReport(summary);
  assert.equal(report.match(/신세계 주류 목록/g).length, 1);
  assert.match(report, /주류 목록 · HTTP 406 · 해당 목록에서 가격 확인 0종/);
  assert.match(report, /뷰티 목록 · HTTP 200 · 해당 목록에서 가격 확인 1종/);
});
